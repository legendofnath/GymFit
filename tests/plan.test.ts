import assert from "node:assert/strict";
import { test } from "node:test";
import { BASELINES } from "../src/lib/catalog";
import type { GeneratorProfile } from "../src/lib/generator";
import type { WorkoutLog } from "../src/lib/history";
import { buildWeekPlan, defaultWeekdays, moveDay, rebuildDay } from "../src/lib/plan";
import { newRecords, personalRecords } from "../src/lib/progress";

const profile: GeneratorProfile = { goal: "bodybuilding", experience: 2, days_per_week: 3, session_minutes: 60, avoid: [], units: "lb" };
const available = new Set(BASELINES.commercial);

test("a planned week puts each split day on a spread-out weekday", () => {
  assert.deepEqual(defaultWeekdays(3), [0, 2, 4]);
  const plan = buildWeekPlan(profile, available, "ppl", 1, 0, "g", { seed: "x" });
  assert.deepEqual(plan.days.map((d) => d.weekday), [0, 2, 4]);
  assert.deepEqual(plan.days.map((d) => d.day.focus), ["Pull", "Legs", "Push"]);
});

test("rebuilding one day changes its exercises and leaves the others", () => {
  const plan = buildWeekPlan(profile, available, "ppl", 0, 0, "g", { seed: "x" });
  const next = rebuildDay(plan, 0, profile, available, { seed: "y" });
  assert.equal(next.days[0].day.focus, plan.days[0].day.focus);
  assert.notDeepEqual(next.days[0].day.exercises.map((e) => e.exercise_id), plan.days[0].day.exercises.map((e) => e.exercise_id));
  assert.deepEqual(next.days[1], plan.days[1]);
});

test("moving a day onto a taken weekday swaps the two", () => {
  const plan = buildWeekPlan(profile, available, "ppl", 0, 0, "g");
  const moved = moveDay(plan, 0, 2);
  assert.equal(moved.days[0].weekday, 2);
  assert.equal(moved.days[1].weekday, 0);
});

test("cardio distance is a record when it beats the farthest before", () => {
  const t0 = new Date(2026, 10, 1).getTime();
  const run = (id: string, n: number, minutes: number, distance: number): WorkoutLog => ({
    id, date: `2026-11-0${n}`, started_at: t0 + n * 864e5 - 36e5, finished_at: t0 + n * 864e5, gym_id: "g", gym_name: "G",
    focus: "Cardio", goal: "weight_loss", unit: "lb", kcal: null,
    exercises: [{ exercise_id: "treadmill_intervals", reps: null, minutes, distance, sets: [{ weight: null, reps: minutes }] }],
  });
  const a = run("a", 1, 30, 2.5);
  const b = run("b", 2, 25, 2.8);
  assert.deepEqual(newRecords([a], b, "lb"), ["Treadmill intervals: farthest, 2.8 mi"]);
  assert.equal(personalRecords([a, b], "treadmill_intervals", "lb").find((r) => r.label === "Farthest")?.value, "2.8 mi");
});

import { weekdaysFrom } from "../src/lib/plan";

test("planning mid-week places the days from today on", () => {
  assert.deepEqual(weekdaysFrom(3, 0), [0, 2, 4]);
  assert.deepEqual(weekdaysFrom(3, 4), [4, 5, 6]);
  assert.deepEqual(weekdaysFrom(3, 2), [2, 3, 5]);
  assert.deepEqual(weekdaysFrom(4, 5), [5, 6]);
});
