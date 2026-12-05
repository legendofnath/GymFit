import assert from "node:assert/strict";
import { test } from "node:test";
import { EQUIPMENT_BY_ID } from "../src/lib/catalog";
import { EXERCISES, EXERCISES_BY_ID } from "../src/lib/exercises";
import { EQUIPMENT_TIPS, EXERCISE_TIPS } from "../src/lib/tips";

test("every exercise has at least two expert tips", () => {
  const missing = EXERCISES.filter((e) => (EXERCISE_TIPS[e.id] ?? []).length < 2).map((e) => e.id);
  assert.deepEqual(missing, []);
});

test("tips only refer to real exercises and equipment", () => {
  for (const id of Object.keys(EXERCISE_TIPS)) assert.ok(EXERCISES_BY_ID[id], id);
  for (const id of Object.keys(EQUIPMENT_TIPS)) assert.ok(EQUIPMENT_BY_ID[id], id);
});
