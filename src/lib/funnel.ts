// ─────────────────────────────────────────────────────────────────────────────
// ONBOARDING FUNNEL INSTRUMENTATION
//
// Answers one question: where do people fall out between installing RYZR and
// actually training? Every step from first launch to first plan emits an event.
//
// Two sinks, on purpose:
//   • Supabase `funnel_events` — the queryable copy we own. Use this to build
//     the funnel report (see docs/funnel-events.md).
//   • Meta app events — lets ad campaigns optimize toward people who actually
//     activate, not merely install.
//
// Every call is fire-and-forget and swallows its own errors. Analytics must
// never break a screen, and must never block navigation.
//
// Pre-signup steps have no user_id, so events are keyed by an anonymous
// per-install device id. Once the user signs up, their events carry BOTH ids —
// that overlap is what lets you stitch an install to an account and measure
// signup drop-off honestly.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { supabase } from './supabase';

export type FunnelStep =
  // Pre-auth
  | 'intro_viewed'
  | 'intro_skipped'
  | 'intro_completed'
  | 'auth_welcome_viewed'
  | 'signup_viewed'
  | 'signup_email_opened'
  | 'signup_submitted'
  | 'signup_completed'
  | 'login_completed'
  | 'social_signin_started'
  | 'social_signin_completed'
  | 'social_signin_cancelled'
  | 'social_signin_failed'
  // Plan choice (fast-path onboarding)
  | 'plan_choice_viewed'
  | 'plan_choice_selected'
  // Static-plan payoff — the free tier's activation moment
  | 'static_plan_ready_viewed'
  | 'static_plan_started'
  // Coach Ryz's guided setup (props: step, how)
  | 'guided_setup_viewed'
  | 'guided_setup_answered'
  | 'guided_setup_missed'
  | 'guided_setup_mic_denied'
  | 'guided_setup_typed_instead'
  | 'guided_setup_review_viewed'
  | 'guided_setup_confirmed'
  // Onboarding questionnaire
  | 'onboarding_basics_viewed'
  | 'onboarding_injuries_viewed'
  | 'onboarding_injuries_skipped'
  | 'onboarding_schedule_viewed'
  | 'onboarding_equipment_viewed'
  | 'onboarding_goals_viewed'
  // Paywall
  | 'premium_prompt_shown'
  | 'paywall_viewed'
  | 'paywall_start_free'
  | 'paywall_purchased'
  | 'trial_started'
  | 'paywall_restored'
  | 'paywall_skipped_already_premium'
  // Payoff
  | 'plan_generation_started'
  | 'plan_ready'
  | 'plan_generation_failed'
  | 'activated_home_viewed'
  // Feature adoption + retention (fired with trackEvent, carry is_premium)
  | 'app_opened'
  | 'workout_started'
  | 'workout_completed'
  | 'ai_plan_regenerated'
  | 'form_coach_opened'
  | 'form_coach_started'
  | 'nutrition_ai_opened'
  | 'nutrition_photo_estimated'
  | 'nutrition_logged'
  | 'coach_chat_opened'
  | 'coach_chat_message_sent'
  // Companion (props: character, mood, variant, milestone)
  | 'avatar_intro_shown'
  | 'avatar_named'
  | 'avatar_hatched'
  | 'avatar_mood_shown'
  | 'avatar_milestone_unlocked'
  | 'avatar_health_prompt_shown'
  | 'avatar_health_prompt_accepted';

/**
 * Funnel steps that also have a name in Meta's own vocabulary.
 *
 * The `ryzr_*` custom events are ours to query, but campaign optimization only
 * bids against Meta's standard events — a custom event is invisible to it. The
 * few steps that matter commercially are therefore sent under both names.
 * Purchases are not in here: they carry a value and go through
 * `logMetaPurchase` / `logMetaTrialStart` below.
 */
const META_STANDARD_EVENTS: Partial<Record<FunnelStep, string>> = {
  signup_completed: 'fb_mobile_complete_registration',
  social_signin_completed: 'fb_mobile_complete_registration',
};

const DEVICE_ID_KEY = 'ryzr_anon_device_id';

let deviceId: Promise<string> | null = null;
/** Steps already sent this launch — keeps screen re-mounts from inflating counts. */
const sentThisSession = new Set<FunnelStep>();

function randomId(): string {
  return [
    Date.now().toString(36),
    Math.random().toString(36).slice(2, 10),
    Math.random().toString(36).slice(2, 10),
  ].join('-');
}

/**
 * Stable per-install id so pre-signup steps can be tied to the same person.
 * One shared promise: a first launch logs several steps at once, and separate
 * reads each found no id and made their own, counting one install as two.
 */
function getDeviceId(): Promise<string> {
  deviceId ??= loadDeviceId();
  return deviceId;
}

async function loadDeviceId(): Promise<string> {
  try {
    let id = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (!id) {
      id = randomId();
      await SecureStore.setItemAsync(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    // SecureStore unavailable — an in-memory id still keeps this launch
    // internally consistent, which is enough to see step-to-step drop-off.
    return randomId();
  }
}

/**
 * Record one funnel step.
 *
 * @param step  the funnel position reached
 * @param props optional small scalar context (kept flat — it lands in a jsonb column)
 * @param once  when true (default) the step is only sent once per app launch
 */
export function logFunnelStep(
  step: FunnelStep,
  props?: Record<string, string | number | boolean>,
  once = true,
): void {
  if (once) {
    if (sentThisSession.has(step)) return;
    sentThisSession.add(step);
  }

  // Deliberately not awaited — callers are render paths and tap handlers.
  void (async () => {
    try {
      const [device_id, sessionRes] = await Promise.all([
        getDeviceId(),
        supabase.auth.getSession().catch(() => null),
      ]);

      await supabase.from('funnel_events').insert({
        device_id,
        user_id: sessionRes?.data?.session?.user?.id ?? null,
        step,
        platform: Platform.OS,
        app_version: Constants.expoConfig?.version ?? null,
        props: props ?? null,
      });
    } catch {
      // Never surface analytics failures to the user.
    }

    try {
      // Loaded lazily: on a build without the Meta SDK linked, importing at
      // module scope would take the whole screen down with it.
      const { AppEventsLogger } = require('react-native-fbsdk-next');
      AppEventsLogger.logEvent(`ryzr_${step}`, props ?? {});
      const standard = META_STANDARD_EVENTS[step];
      if (standard) AppEventsLogger.logEvent(standard, props ?? {});
    } catch {
      // Meta SDK absent or not initialized — the Supabase copy still landed.
    }
  })();
}

/**
 * Report a completed purchase to Meta as `fb_mobile_purchase`.
 *
 * This is the ads-side twin of the `paywall_purchased` funnel step: our own
 * copy records that it happened, this one carries the money, which is what
 * value-based campaign optimization bids against. Called from the purchase
 * choke points in subscriptionStore so every paywall surface is covered once.
 */
export function logMetaPurchase(
  amount: number,
  currency: string,
  props?: Record<string, string | number | boolean>,
): void {
  if (!Number.isFinite(amount) || amount <= 0 || !currency) return;
  try {
    const { AppEventsLogger } = require('react-native-fbsdk-next');
    AppEventsLogger.logPurchase(amount, currency, props ?? {});
  } catch {
    // Meta SDK absent or not initialized — the Supabase copy still landed.
  }
}

/**
 * Report a started free trial to Meta as `StartTrial`.
 *
 * Deliberately not a purchase: no money has changed hands yet, so reporting it
 * as one would teach the campaign to bid against revenue that may never
 * arrive. The value is the price the trial converts into, which is what Meta
 * expects on this event.
 */
export function logMetaTrialStart(
  amount: number,
  currency: string,
  props?: Record<string, string | number | boolean>,
): void {
  if (!currency) return;
  try {
    const { AppEventsLogger } = require('react-native-fbsdk-next');
    AppEventsLogger.logEvent('StartTrial', Number.isFinite(amount) ? amount : 0, {
      fb_currency: currency,
      ...(props ?? {}),
    });
  } catch {
    // Meta SDK absent or not initialized — the Supabase copy still landed.
  }
}

/**
 * Record a product-usage event (feature adoption / retention). Same sinks as
 * logFunnelStep, but every event carries `is_premium` so adoption can be split
 * by plan. Pass `once = false` for events that can legitimately repeat.
 */
export function trackEvent(
  step: FunnelStep,
  props?: Record<string, string | number | boolean>,
  once = false,
): void {
  let is_premium = false;
  try {
    // Lazy require: subscriptionStore imports this module, so a top-level
    // import would be circular.
    is_premium = !!require('../store/subscriptionStore').useSubscriptionStore.getState().isPremium;
  } catch {
    // Store unavailable — leave the flag false rather than drop the event.
  }
  logFunnelStep(step, { ...props, is_premium }, once);
}

/** Log a step once when a screen mounts. */
export function useFunnelStep(
  step: FunnelStep,
  props?: Record<string, string | number | boolean>,
): void {
  useEffect(() => {
    logFunnelStep(step, props);
    // Intentionally mount-only: this measures "reached this screen", and
    // re-running on prop changes would double-count the same arrival.
  }, []);
}
