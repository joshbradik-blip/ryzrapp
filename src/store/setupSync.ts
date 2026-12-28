import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { getExerciseById } from '../constants/exercises';
import { characterById, type AvatarCharacterId } from '../lib/avatar';
import { decide, fromSaved, joinDays, toSaved, whoseSetup, type SavedSetup, type Setup } from '../lib/accountSetup';
import { useProfileStore } from './profileStore';
import { useWorkoutStore } from './workoutStore';
import { useAvatarStore } from './avatarStore';
import { useHistoryStore } from './historyStore';
import { useNutritionStore } from './nutritionStore';
import { useBodyStore } from './bodyStore';
import { useWearablesStore } from './wearablesStore';

// Keeps the phone's setup and the account's copy in step, and makes sure one
// person's setup is never shown to, or saved under, another. The decisions are
// pure and tested in src/lib/accountSetup.ts; this file only carries them out.
//
// Two rules shape everything here:
//  - Someone who already has their setup on the phone never waits for the
//    network. The check runs behind the app they are using.
//  - Any failure leaves the phone's copy alone and tries again later.

const META_KEY = 'ryzr-setup-sync';
const SPARE_KEY = 'ryzr-setup-spare:';
const PUSH_DELAY_MS = 3000;
const FETCH_TIMEOUT_MS = 8000;
const NEW_ACCOUNT_MS = 10 * 60 * 1000;

interface Meta {
  ownerId: string | null;
  dirty: boolean;
  changedAt: number;
  seenRev: string | null;
}
const NO_META: Meta = { ownerId: null, dirty: false, changedAt: 0, seenRev: null };

interface SetupSyncState {
  /** The account this phone's setup has been checked against. Until it matches
   *  the signed-in user, what is on the phone may be someone else's. */
  userId: string | null;
  /** `failed` only matters to someone with no setup on the phone. */
  status: 'checking' | 'ready' | 'failed';
  retry: () => void;
  /** Gives up waiting for the saved copy and sets up again. */
  skip: () => void;
}

let meta: Meta = { ...NO_META };
let user: { id: string; justSignedIn: boolean } | null = null;
/** Bumped on every sign-in or sign-out, so late replies are ignored. */
let turn = 0;
let lastSaved = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let pushing: Promise<void> | null = null;
/** True while this file is writing to the stores itself. */
let applying = false;

const saveMeta = (patch: Partial<Meta>) => {
  meta = { ...meta, ...patch };
  return AsyncStorage.setItem(META_KEY, JSON.stringify(meta)).catch(() => {});
};

export const useSetupSync = create<SetupSyncState>((set) => ({
  userId: null,
  status: 'checking',
  retry: () => { if (user) compare(turn); },
  skip: () => set({ status: 'ready' }),
}));

// ── Reading and writing the stores ───────────────────────────────────────────

function readLocal(): SavedSetup | null {
  const p = useProfileStore.getState();
  const w = useWorkoutStore.getState();
  const a = useAvatarStore.getState();
  if (!p.profile?.onboarding_complete || w.workouts.length === 0) return null;
  const setup: Setup = {
    profile: p.profile,
    injuries: p.injuries,
    disabilities: p.disabilities,
    schedule: p.schedulePrefs,
    goals: p.goals,
    equipment: p.equipment,
    workouts: w.workouts,
    workoutIndex: w.currentWorkoutIndex,
    buddy: {
      name: a.name, character: a.character, openDays: a.openDays, slipsSince: a.slipsSince,
      introSeenAt: a.introSeenAt, hatchedAt: a.hatchedAt, seenMilestones: a.seenMilestones, seenStage: a.seenStage,
    },
  };
  return toSaved(setup, getExerciseById);
}

function writeLocal(s: Setup) {
  applying = true;
  try {
    useProfileStore.setState({
      profile: s.profile, injuries: s.injuries, disabilities: s.disabilities,
      schedulePrefs: s.schedule, goals: s.goals, equipment: s.equipment,
    });
    useWorkoutStore.setState({
      workouts: s.workouts, currentWorkoutIndex: s.workoutIndex, todayWorkout: s.workouts[s.workoutIndex],
    });
    const here = useAvatarStore.getState();
    useAvatarStore.setState({
      name: s.buddy.name,
      character: characterById(s.buddy.character as AvatarCharacterId).id,
      openDays: joinDays(here.openDays, s.buddy.openDays),
      slipsSince: s.buddy.slipsSince ?? here.slipsSince,
      introSeenAt: s.buddy.introSeenAt,
      hatchedAt: s.buddy.hatchedAt,
      seenMilestones: s.buddy.seenMilestones,
      seenStage: s.buddy.seenStage,
      setupPending: false,
    });
  } finally {
    applying = false;
  }
}

/** Removes everything personal the last user left on this phone. */
function clearLocal() {
  applying = true;
  try {
    useProfileStore.getState().reset();
    useWorkoutStore.getState().reset();
    useWorkoutStore.setState({
      workouts: [], todayWorkout: null, currentWorkoutIndex: 0, pendingCoachMessages: [], lastCoachMessageDate: null,
    });
    useAvatarStore.getState().reset();
    useAvatarStore.getState().recordOpen();
  } finally {
    applying = false;
  }
}

/** In-memory records are per user but never emptied by a sign-out, so the next
 *  person would briefly see them. */
function clearRecords() {
  useHistoryStore.setState(useHistoryStore.getInitialState());
  useNutritionStore.setState({ entries: [] });
  useBodyStore.setState({ latest: null, previous: null });
  useWearablesStore.setState({ today: null, bodyComp: null, history: [], readiness: null });
}

const hydrated = (store: { persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void } }) =>
  new Promise<void>((resolve) => {
    if (store.persist.hasHydrated()) return resolve();
    // Never hold the app on a storage problem.
    const give = setTimeout(done, 3000);
    const off = store.persist.onFinishHydration(done);
    function done() { clearTimeout(give); off?.(); resolve(); }
  });

// ── Signing in ───────────────────────────────────────────────────────────────

async function begin(u: User, justSignedIn: boolean) {
  const mine = ++turn;
  user = { id: u.id, justSignedIn };
  useSetupSync.setState({ status: 'checking' });
  let newAccount = false;
  try {
    await Promise.all([hydrated(useProfileStore), hydrated(useWorkoutStore), hydrated(useAvatarStore)]);
    const raw = await AsyncStorage.getItem(META_KEY).catch(() => null);
    if (mine !== turn) return;
    // No file: what is in memory is right (all blank on a first launch).
    if (raw) meta = { ...NO_META, ...JSON.parse(raw) };

    // Both times are the server's, so a wrong phone clock can't confuse this.
    const age = Date.parse(u.last_sign_in_at ?? '') - Date.parse(u.created_at);
    newAccount = justSignedIn && age >= 0 && age < NEW_ACCOUNT_MS;

    const local = readLocal();
    const profile = useProfileStore.getState().profile;
    const who = whoseSetup({
      // Any answers count here, finished or not.
      userId: u.id, ownerId: meta.ownerId, hasLocal: !!profile,
      profileId: profile?.id ?? '', justSignedIn, newAccount,
    });
    if (who === 'clear') {
      // Work the last person's account never received is set aside for them.
      if (local && (meta.dirty || !meta.ownerId)) {
        await AsyncStorage.setItem(
          SPARE_KEY + (meta.ownerId ?? 'unknown'),
          JSON.stringify({ data: local, changedAt: meta.changedAt, seenRev: meta.seenRev }),
        ).catch(() => {});
      }
      if (mine !== turn) return;
      clearLocal();
      await saveMeta({ ...NO_META, ownerId: u.id });
      await takeSpare(u.id, newAccount);
    } else {
      await saveMeta({ ownerId: u.id });
    }
    if (mine !== turn) return;
    if (justSignedIn) clearRecords();
  } catch (e) {
    console.warn('[setupSync] could not check this phone:', e);
  }
  if (mine !== turn) return;
  lastSaved = JSON.stringify(readLocal());
  // Nothing can be saved for an account made a moment ago: don't make it wait.
  useSetupSync.setState({ userId: u.id, status: newAccount && lastSaved === 'null' ? 'ready' : 'checking' });
  await compare(mine);
}

/** Puts back a setup this phone was holding for the person now signing in. */
async function takeSpare(userId: string, newAccount: boolean) {
  const key = SPARE_KEY + userId;
  const raw = await AsyncStorage.getItem(key).catch(() => null);
  if (!raw || newAccount) return;
  const spare = JSON.parse(raw);
  const setup = fromSaved(spare.data, userId, getExerciseById);
  if (setup) {
    writeLocal(setup);
    await saveMeta({ dirty: true, changedAt: spare.changedAt ?? 0, seenRev: spare.seenRev ?? null });
  }
  await AsyncStorage.removeItem(key).catch(() => {});
}

function end() {
  turn += 1;
  user = null;
  if (timer) clearTimeout(timer);
  timer = null;
  useSetupSync.setState({ userId: null, status: 'checking' });
}

// ── Comparing with the account ───────────────────────────────────────────────

async function fetchRemote(userId: string) {
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), FETCH_TIMEOUT_MS));
  const query = supabase.from('user_setup').select('data, changed_at, updated_at').eq('user_id', userId).maybeSingle();
  const { data, error } = await Promise.race([query, timeout]);
  if (error) throw error;
  return data as { data: unknown; changed_at: number; updated_at: string } | null;
}

async function compare(mine: number) {
  if (!user) return;
  const { id, justSignedIn } = user;
  if (useSetupSync.getState().status === 'failed') useSetupSync.setState({ status: 'checking' });
  try {
    const row = await fetchRemote(id);
    if (mine !== turn) return;
    const setup = row ? fromSaved(row.data, id, getExerciseById) : null;
    const hasLocal = !!readLocal();
    const action = decide({
      hasLocal, dirty: meta.dirty, changedAt: meta.changedAt, seenRev: meta.seenRev, justSignedIn,
      remote: row && setup ? { rev: row.updated_at, changedAt: Number(row.changed_at) || 0 } : null,
    });
    // Onboarding under way: someone who chose to set up again is not
    // interrupted by the old copy arriving late.
    const busy = !hasLocal && useSetupSync.getState().status === 'ready';
    if (action === 'pull' && row && setup && !busy) {
      writeLocal(setup);
      await saveMeta({ dirty: false, changedAt: Number(row.changed_at) || 0, seenRev: row.updated_at });
      lastSaved = JSON.stringify(readLocal());
    } else if (action === 'push') {
      await saveMeta({ dirty: true });
      schedulePush(0);
    } else if (row && setup && !busy) {
      await saveMeta({ seenRev: row.updated_at });
    }
    if (mine === turn) useSetupSync.setState({ status: 'ready' });
  } catch (e) {
    console.warn('[setupSync] could not reach the account copy:', e);
    if (mine === turn && useSetupSync.getState().status !== 'ready') useSetupSync.setState({ status: 'failed' });
  }
}

// ── Saving changes ───────────────────────────────────────────────────────────

function noteChange() {
  if (applying || !user || useSetupSync.getState().userId !== user.id) return;
  const local = readLocal();
  if (!local) return;
  const now = JSON.stringify(local);
  if (now === lastSaved) return;
  // The companion records what it has shown just by being looked at. Before
  // the account has been compared, that must not make an old phone's plan look
  // newer than one changed elsewhere.
  const before = JSON.parse(lastSaved) as SavedSetup | null;
  const looksOnly = !!before && JSON.stringify({ ...before, buddy: null }) === JSON.stringify({ ...local, buddy: null });
  lastSaved = now;
  const real = !looksOnly || useSetupSync.getState().status === 'ready';
  saveMeta({ dirty: true, ...(real ? { changedAt: Date.now() } : {}) });
  schedulePush(PUSH_DELAY_MS);
}

function schedulePush(delay: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; push(); }, delay);
}

/** Sends the phone's setup to the account. Never throws; a failure stays
 *  marked and goes with the next change, foreground or launch. */
function push(): Promise<void> {
  if (pushing) return pushing.then(() => (meta.dirty ? push() : undefined));
  const mine = turn;
  const id = user?.id;
  // An earlier check failed: compare first, which saves if this phone is ahead.
  if (id && meta.dirty && useSetupSync.getState().status === 'failed') return compare(mine);
  // Not before the first comparison: this phone's copy may be the stale one.
  if (!id || !meta.dirty || meta.ownerId !== id || useSetupSync.getState().status !== 'ready') return Promise.resolve();
  const data = readLocal();
  if (!data) return Promise.resolve();
  const sent = JSON.stringify(data);
  let failed = true;
  pushing = (async () => {
    try {
      const { data: row, error } = await supabase
        .from('user_setup')
        .upsert({ user_id: id, data, changed_at: meta.changedAt }, { onConflict: 'user_id' })
        .select('updated_at')
        .single();
      if (error) throw error;
      if (mine !== turn) return;
      failed = false;
      await saveMeta({ seenRev: row.updated_at, dirty: JSON.stringify(readLocal()) !== sent });
    } catch (e) {
      console.warn('[setupSync] save failed, will retry:', e);
    }
  })().finally(() => {
    pushing = null;
    if (!failed && meta.dirty && mine === turn) schedulePush(PUSH_DELAY_MS);
  });
  return pushing;
}

/** Sends anything unsaved before signing out. Waits briefly, never blocks it. */
export async function flushSetup(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  await Promise.race([push(), new Promise<void>((r) => setTimeout(r, 3000))]);
}

/** After an account is deleted: nothing of it stays on this phone. */
export async function forgetSetup(): Promise<void> {
  const id = user?.id ?? meta.ownerId;
  end();
  clearLocal();
  clearRecords();
  await saveMeta({ ...NO_META });
  if (id) await AsyncStorage.removeItem(SPARE_KEY + id).catch(() => {});
}

/** Mount once, in RootNavigator. */
export function useSetupSyncLifecycle(u: User | null, initialized: boolean): void {
  const wasSignedOut = useRef(false);
  const id = u?.id ?? null;
  useEffect(() => {
    if (!initialized) return;
    if (!u) {
      wasSignedOut.current = true;
      end();
      return;
    }
    begin(u, wasSignedOut.current);
    // Keyed on the id: token refreshes hand over a new user object for the same
    // person, and must not start this again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, initialized]);

  useEffect(() => {
    const offs = [
      useProfileStore.subscribe(noteChange),
      // Rest timers tick this store every second; only the plan matters.
      useWorkoutStore.subscribe((s, p) => {
        if (s.workouts !== p.workouts || s.currentWorkoutIndex !== p.currentWorkoutIndex) noteChange();
      }),
      useAvatarStore.subscribe(noteChange),
    ];
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background' && meta.dirty) flushSetup();
      else if (state === 'active') {
        if (useSetupSync.getState().status === 'failed') compare(turn);
        else if (meta.dirty) schedulePush(0);
      }
    });
    return () => { offs.forEach((off) => off()); app.remove(); };
  }, []);
}
