import assert from "node:assert/strict";
import { test } from "node:test";
import { IDLE_LIMIT_MIN, TIMER_CAP_SECONDS, elapsedSeconds, finishTimeFrom, isLeftOpen, lastActive, timerEnd } from "../src/lib/session";
import type { Session } from "../src/lib/store";

const MIN = 60000;
const base = (patch: Partial<Session> = {}): Session => ({
  day: { focus: "Test", exercises: [] } as unknown as Session["day"],
  gymId: "g",
  goal: "strength",
  minutes: 60,
  start: "18:00",
  started_at: 1_000_000_000_000,
  ...patch,
});

test("an active workout is not left open and its clock keeps running", () => {
  const s = base({ last_active_at: 1_000_000_000_000 + 30 * MIN });
  const now = s.last_active_at! + 20 * MIN;
  assert.equal(isLeftOpen(s, now), false);
  assert.equal(elapsedSeconds(s, now), 50 * 60);
});

test("with nothing logged past the idle limit, the workout is left open and the clock stops", () => {
  const last = 1_000_000_000_000 + 40 * MIN;
  const s = base({ last_active_at: last });
  const now = last + (IDLE_LIMIT_MIN + 1) * MIN;
  assert.equal(isLeftOpen(s, now), true);
  assert.equal(lastActive(s), last);
  assert.equal(elapsedSeconds(s, now), 40 * 60);
});

test("a workout never started is never left open", () => {
  assert.equal(isLeftOpen(base({ started_at: null }), Date.now()), false);
});

test("a timer left running stops at the cap, or twice its target for long cardio", () => {
  const t0 = 1_000_000_000_000;
  assert.equal(timerEnd(base({ timer: { exercise_id: "x", index: 0, started_at: t0, unit: "seconds", target_seconds: 45 } })), t0 + TIMER_CAP_SECONDS * 1000);
  assert.equal(timerEnd(base({ timer: { exercise_id: "x", index: 0, started_at: t0, unit: "minutes", target_seconds: 1200 } })), t0 + 2400_000);
});

test("a typed finish time must fall after the start and not in the future", () => {
  const start = new Date(2026, 11, 4, 18, 0).getTime();
  const now = new Date(2026, 11, 5, 9, 0).getTime();
  assert.equal(finishTimeFrom("19:10", start, now), new Date(2026, 11, 4, 19, 10).getTime());
  // Past midnight still works.
  assert.equal(finishTimeFrom("00:30", start, now), new Date(2026, 11, 5, 0, 30).getTime());
  assert.equal(finishTimeFrom("17:30", start, now), null);
  assert.equal(finishTimeFrom("nope", start, now), null);
});

test("a long cardio timer keeps the workout open past the idle limit", () => {
  const t0 = 1_000_000_000_000;
  const s = base({ started_at: t0, last_active_at: t0, timer: { exercise_id: "x", index: 0, started_at: t0, unit: "minutes", target_seconds: 45 * 60 } });
  assert.equal(isLeftOpen(s, t0 + 40 * MIN), false);
  assert.equal(isLeftOpen(base({ started_at: t0, last_active_at: t0 }), t0 + 31 * MIN), true);
});
