import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkoutLog } from "../src/lib/history";
import { estimate1RM, exerciseSessions, newRecords, personalRecords } from "../src/lib/progress";

const day = 86400000;
const t0 = new Date(2026, 10, 1, 18).getTime();
const w = (n: number, exercises: WorkoutLog["exercises"], unit: "lb" | "kg" = "lb"): WorkoutLog => ({
  id: `w${n}`, date: `2026-11-0${n}`, started_at: t0 + n * day - 3600e3, finished_at: t0 + n * day,
  gym_id: "g", gym_name: "Gym", focus: "Push", goal: "strength", unit, exercises, kcal: null,
});
const bench = (sets: [number, number][]) => ({ exercise_id: "barbell_bench_press", reps: [5, 8] as [number, number], minutes: null, sets: sets.map(([weight, reps]) => ({ weight, reps })) });

test("estimated max uses Epley and ignores sets over 12 reps", () => {
  assert.equal(estimate1RM(200, 1), 200);
  assert.equal(Math.round(estimate1RM(185, 5)!), 216);
  assert.equal(estimate1RM(100, 15), null);
});

test("sessions pick the best set by estimated max and convert units", () => {
  const logs = [w(1, [bench([[185, 5], [195, 2]])]), w(2, [bench([[100, 5]])], "kg")];
  const s = exerciseSessions(logs, "barbell_bench_press", "lb");
  assert.equal(s.length, 2);
  assert.deepEqual(s[0].best, { weight: 185, reps: 5 });
  assert.equal(s[1].best.weight, 220.5);
});

test("records list heaviest set, estimated max and best workout", () => {
  const logs = [w(1, [bench([[185, 5], [185, 5]])]), w(2, [bench([[195, 3]])])];
  const r = personalRecords(logs, "barbell_bench_press", "lb");
  assert.deepEqual(r.map((x) => x.label), ["Heaviest set", "Estimated max", "Most weight in a workout"]);
  assert.equal(r[0].value, "195 lb × 3");
  assert.equal(r[1].value, "216 lb");
  assert.equal(r[2].value, "1,850 lb");
});

test("a new workout announces a heavier set, but a first attempt is not a record", () => {
  const before = [w(1, [bench([[185, 5]])])];
  assert.deepEqual(newRecords([], before[0], "lb"), []);
  assert.deepEqual(newRecords(before, w(2, [bench([[190, 3]])]), "lb"), ["Barbell bench press: heaviest set, 190 lb"]);
  assert.deepEqual(newRecords(before, w(2, [bench([[185, 7]])]), "lb"), ["Barbell bench press: best estimated max, 228 lb"]);
  assert.deepEqual(newRecords(before, w(2, [bench([[175, 5]])]), "lb"), []);
});

test("holds track the longest hold in seconds", () => {
  const plank = (reps: number) => ({ exercise_id: "plank", reps: [6, 9] as [number, number], minutes: null, sets: [{ weight: null, reps }] });
  const logs = [w(1, [plank(6)]), w(2, [plank(9)])];
  assert.equal(personalRecords(logs, "plank", "lb")[0].value, "45 sec");
  assert.deepEqual(newRecords([logs[0]], logs[1], "lb"), ["Plank: longest hold, 45 sec"]);
});

import { buildEdited, toDraft } from "../src/lib/edit";

test("editing a workout changes sets and times and keeps holds in 5-second reps", () => {
  const log = w(1, [bench([[185, 5], [185, 5]]), { exercise_id: "plank", reps: [6, 9], minutes: null, sets: [{ weight: null, reps: 8 }] }]);
  const draft = toDraft(log);
  assert.equal(draft.exercises[1].sets[0].reps, "40");
  draft.exercises[0].sets[1] = { weight: "195", reps: "3" };
  draft.exercises[1].sets[0].reps = "60";
  draft.start = "17:00";
  draft.end = "18:15";
  const out = buildEdited(log, draft, 80, t0 + 30 * day);
  assert.ok(typeof out !== "string");
  assert.deepEqual(out.exercises[0].sets[1], { weight: 195, reps: 3 });
  assert.equal(out.exercises[1].sets[0].reps, 12);
  assert.equal((out.finished_at - out.started_at) / 60000, 75);
  assert.equal(out.kcal, Math.round(5 * 80 * 1.25));
});

test("an edit with no sets, a future finish or over 6 hours is refused", () => {
  const log = w(1, [bench([[185, 5]])]);
  const empty = toDraft(log);
  empty.exercises[0].sets[0].reps = "0";
  assert.match(buildEdited(log, empty, 80, t0 + 30 * day) as string, /at least one set/);
  const long = toDraft(log);
  long.start = "08:00";
  long.end = "18:00";
  assert.match(buildEdited(log, long, 80, t0 + 30 * day) as string, /6 hours/);
  assert.match(buildEdited(log, toDraft(log), 80, t0) as string, /future/);
});

import { repsToBeat } from "../src/lib/progress";

test("reps to beat the record at a given weight", () => {
  // Best estimated max 216 (185 x 5). At 185 it takes 6 reps; at 205, 2 reps; at 135 it is out of reach.
  const best = estimate1RM(185, 5)!;
  assert.equal(repsToBeat(best, 185), 6);
  assert.equal(repsToBeat(best, 205), 2);
  assert.equal(repsToBeat(best, 135), null);
  assert.equal(repsToBeat(null, 185), null);
});

import { addedExercise } from "../src/lib/edit";

test("an exercise added to a past workout is saved with its sets", () => {
  const log = w(1, [bench([[185, 5]])]);
  const draft = toDraft(log);
  const curl = addedExercise("dumbbell_curl");
  curl.sets = [{ weight: "30", reps: "12" }, { weight: "30", reps: "10" }];
  const walk = addedExercise("treadmill_incline_walk");
  walk.sets[0].reps = "25";
  draft.exercises.push(curl, walk);
  const out = buildEdited(log, draft, 80, t0 + 30 * day) as WorkoutLog;
  assert.deepEqual(out.exercises[1].sets, [{ weight: 30, reps: 12 }, { weight: 30, reps: 10 }]);
  assert.equal(out.exercises[2].minutes, 25);
});
