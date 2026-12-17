import assert from "node:assert/strict";
import { test } from "node:test";
import { exportBackup, readBackup } from "../src/lib/data";
import type { State } from "../src/lib/store";

const state: State = {
  hydrated: true,
  body: { age: 30, sex: "male", height_cm: 178, weight_kg: 80 },
  prefs: { goal: "strength", experience: 2, days_per_week: 4, session_minutes: 60, avoid: [], units: "lb", split: "upper_lower" },
  gymId: "lafitness-phoenix-greenway",
  customGyms: [],
  edits: { "lafitness-phoenix-greenway": { added: ["sled"], removed: ["dip_station"] } },
  session: null,
  bodyLog: [], plan: null, log: [
    {
      id: "w1", date: "2026-12-01", started_at: 1, finished_at: 3600001, gym_id: "g", gym_name: "Gym",
      focus: "Upper", goal: "strength", unit: "lb", kcal: 300,
      exercises: [{ exercise_id: "barbell_bench_press", reps: [4, 6], minutes: null, sets: [{ weight: 185, reps: 5 }] }],
    },
  ],
};

test("a backup file round-trips everything except the workout in progress", () => {
  const { filename, text } = exportBackup(state, new Date(2026, 11, 4, 20, 30).getTime());
  assert.equal(filename, "plate-expectations-backup-2026-12-04.json");
  const read = readBackup(text);
  assert.ok(read.ok);
  if (!read.ok) return;
  assert.equal(read.workouts, 1);
  assert.deepEqual(read.data.log, state.log);
  assert.deepEqual(read.data.prefs, state.prefs);
  assert.deepEqual(read.data.edits, state.edits);
  assert.equal(read.data.gymId, state.gymId);
});

test("files that are not Plate Expectations backups, or are damaged, are refused", () => {
  assert.equal(readBackup("not json").ok, false);
  assert.equal(readBackup(JSON.stringify({ app: "Other", version: 1, data: {} })).ok, false);
  assert.equal(readBackup(JSON.stringify({ app: "Plate Expectations", version: 99, data: {} })).ok, false);
  const damaged = JSON.parse(exportBackup(state, 0).text);
  damaged.data.log.push({ id: 5 });
  assert.equal(readBackup(JSON.stringify(damaged)).ok, false);
});

test("backups made under the old GymFit name still import", () => {
  const old = JSON.parse(exportBackup(state, 0).text);
  old.app = "GymFit";
  assert.equal(readBackup(JSON.stringify(old)).ok, true);
});
