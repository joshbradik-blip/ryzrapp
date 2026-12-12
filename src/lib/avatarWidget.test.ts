import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAvatar, expressionForMood } from './avatar';
import {
  WIDGET_SNAPSHOT_VERSION,
  buildWidgetSnapshot,
  parseWidgetSnapshot,
  widgetViewFor,
} from './avatarWidget';

const url = (c: string, s: string, e: string) => `https://x/companion/${c}-${s}-${e}.png`;

function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n, 12));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

test('the widget dims on exactly the days the app would', () => {
  // The widget runs for days without the app, so its own day counting must
  // land on the same mood the app computes for every gap length.
  const last = '2026-12-01';
  const avatar = computeAvatar({ openDays: [], workoutDays: [last], today: last, character: 'brawler' });
  const snap = buildWidgetSnapshot(avatar, last, url);
  for (let gap = 0; gap <= 12; gap++) {
    const today = addDays(last, gap);
    const app = computeAvatar({ openDays: [], workoutDays: [last], today, character: 'brawler' });
    const view = widgetViewFor(snap, today);
    assert.equal(view.mood, app.mood, `gap ${gap}`);
    assert.equal(view.line, app.moodLine, `gap ${gap}`);
    assert.equal(view.glow, app.glow, `gap ${gap}`);
    assert.equal(view.expression, expressionForMood(app.mood));
    assert.equal(view.image, url('brawler', 'hatchling', view.expression));
  }
});

test('a user who has never trained sees the new-egg rung', () => {
  const avatar = computeAvatar({ openDays: ['2026-12-01'], workoutDays: [], today: '2026-12-01' });
  const view = widgetViewFor(buildWidgetSnapshot(avatar, null, url), '2026-12-09');
  assert.equal(view.mood, 'new');
  assert.equal(view.expression, 'calm');
});

test('a clock behind the last workout reads as today, not negative days', () => {
  const avatar = computeAvatar({ openDays: [], workoutDays: ['2026-12-05'], today: '2026-12-05' });
  assert.equal(widgetViewFor(buildWidgetSnapshot(avatar, '2026-12-05', url), '2026-12-03').mood, 'fired_up');
});

test('snapshot carries names and stills for the current stage only', () => {
  const days = Array.from({ length: 40 }, (_, i) => addDays('2026-10-01', i));
  const avatar = computeAvatar({ openDays: days, workoutDays: days, today: days[39], character: 'runner' });
  const snap = buildWidgetSnapshot(avatar, days[39], url);
  assert.equal(snap.stage, avatar.stage.id);
  assert.equal(snap.stageName, avatar.stageName);
  assert.equal(snap.characterName, 'Runner');
  assert.deepEqual(Object.keys(snap.images).sort(), ['calm', 'fired', 'rest']);
  assert.ok(snap.progress >= 0 && snap.progress <= 1);
});

test('parse rejects junk and other shape versions', () => {
  assert.equal(parseWidgetSnapshot(null), null);
  assert.equal(parseWidgetSnapshot('{nope'), null);
  assert.equal(parseWidgetSnapshot(JSON.stringify({ v: WIDGET_SNAPSHOT_VERSION + 1, ladder: [{}] })), null);
  const avatar = computeAvatar({ openDays: [], workoutDays: [] });
  const snap = buildWidgetSnapshot(avatar, null, url);
  assert.deepEqual(parseWidgetSnapshot(JSON.stringify(snap)), snap);
});
