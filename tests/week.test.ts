import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkoutLog } from "../src/lib/history";
import { weekStart, weekSummary } from "../src/lib/week";

// Wednesday Dec 2 2026, 18:00 local.
const wed = new Date(2026, 11, 2, 18).getTime();
const day = 86400000;
const w = (id: string, finished: number, sets: [number, number][], exercise = "barbell_bench_press"): WorkoutLog => ({
  id, date: "x", started_at: finished - 3600e3, finished_at: finished, gym_id: "g", gym_name: "Gym", focus: "Push", goal: "strength", unit: "lb", kcal: 300,
  exercises: [{ exercise_id: exercise, reps: [3, 8], minutes: null, sets: sets.map(([weight, reps]) => ({ weight, reps })) }],
});

test("weeks start on Monday", () => {
  const start = weekStart(wed);
  assert.equal(new Date(start).getDay(), 1);
  assert.equal(new Date(start).getDate(), 30); // Mon Nov 30
  assert.equal(new Date(weekStart(wed, -1)).getDate(), 23);
});

test("a week sums its workouts, compares with the week before and lists its records", () => {
  const logs = [
    w("a", wed - 7 * day, [[185, 5], [185, 5]]), // last week
    w("b", wed, [[195, 3], [185, 7]]), // this week: heavier set
    w("c", wed + 2 * day, [[175, 9]]), // this week: more reps at 175, not a higher max
  ];
  const s = weekSummary(logs, weekStart(wed), "lb");
  assert.equal(s.workouts, 2);
  assert.equal(s.minutes, 120);
  assert.equal(s.kcal, 600);
  assert.equal(s.volume, 195 * 3 + 185 * 7 + 175 * 9);
  assert.equal(s.muscles.chest, 3);
  assert.equal(s.previous.workouts, 1);
  assert.equal(s.previous.volume, 1850);
  assert.deepEqual(s.records.map((r) => r.text), ["Barbell bench press: heaviest set, 195 lb", "Barbell bench press: most reps at 175 lb, 9"]);
});
