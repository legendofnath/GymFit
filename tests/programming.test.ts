import assert from "node:assert/strict";
import { test } from "node:test";
import { BASELINES } from "../src/lib/catalog";
import { EXERCISES_BY_ID } from "../src/lib/exercises";
import { generateSplitDay, type GeneratorProfile } from "../src/lib/generator";
import { CALISTHENICS_KIT } from "../src/lib/goals";

const commercial = new Set(BASELINES.commercial);
const base: GeneratorProfile = { goal: "bodybuilding", experience: 2, days_per_week: 3, session_minutes: 75, avoid: [], units: "lb" };
const ids = (d: { exercises: { exercise_id: string }[] }) => d.exercises.map((e) => e.exercise_id);

test("a pinned exercise stays on its day", () => {
  const plain = ids(generateSplitDay(base, commercial, "ppl", 0, { seed: "p" }));
  const pick = "incline_dumbbell_fly";
  assert.ok(!plain.includes(pick));
  const pinned = ids(generateSplitDay({ ...base, pins: { "ppl:0": [pick] } }, commercial, "ppl", 0, { seed: "p" }));
  assert.ok(pinned.includes(pick));
});

test("an excluded exercise is never suggested", () => {
  const first = ids(generateSplitDay(base, commercial, "ppl", 0, { seed: "x" }));
  const again = ids(generateSplitDay({ ...base, excluded: [first[0]] }, commercial, "ppl", 0, { seed: "x" }));
  assert.ok(!again.includes(first[0]));
});

test("a focus muscle gets an extra exercise on days that train it", () => {
  const long = { ...base, session_minutes: 100 };
  const legs = generateSplitDay(long, commercial, "ppl", 2, { seed: "f" });
  const focused = generateSplitDay({ ...long, focus: ["glutes"] }, commercial, "ppl", 2, { seed: "f" });
  const glutes = (d: typeof legs) => d.exercises.filter((e) => EXERCISES_BY_ID[e.exercise_id].muscle === "glutes").length;
  assert.ok(glutes(focused) > glutes(legs));
});

test("calisthenics picks body-weight work at a full gym", () => {
  const day = generateSplitDay({ ...base, goal: "calisthenics" }, commercial, "full_body", 0, { seed: "c" });
  const bw = day.exercises.filter((e) => EXERCISES_BY_ID[e.exercise_id].requires.every((r) => CALISTHENICS_KIT.has(r)));
  assert.ok(bw.length >= day.exercises.length - 1, ids(day).join(", "));
});

test("endurance ends every day with cardio", () => {
  const day = generateSplitDay({ ...base, goal: "endurance" }, commercial, "upper_lower", 0, { seed: "e" });
  assert.equal(day.exercises.at(-1)?.minutes !== null, true);
});

test("steady variety keeps last week's exercises; fresh changes them", () => {
  const first = ids(generateSplitDay(base, commercial, "ppl", 0, { seed: "v" }));
  const recent = [...first, ...first];
  const steady = ids(generateSplitDay({ ...base, variety: "steady" }, commercial, "ppl", 0, { seed: "v", recent }));
  const fresh = ids(generateSplitDay({ ...base, variety: "fresh" }, commercial, "ppl", 0, { seed: "v", recent }));
  const kept = (list: string[]) => list.filter((id) => first.includes(id)).length;
  assert.equal(kept(steady), first.length);
  assert.ok(kept(fresh) < kept(steady));
});

test("balanced variety keeps the main lift and rotates accessories", () => {
  const first = generateSplitDay(base, commercial, "ppl", 0, { seed: "b" });
  const recent = [...ids(first), ...ids(first)];
  const next = generateSplitDay(base, commercial, "ppl", 0, { seed: "b", recent });
  assert.equal(next.exercises[0].exercise_id, first.exercises[0].exercise_id);
  assert.ok(ids(next).some((id) => !ids(first).includes(id)));
});

test("a lighter session has fewer sets and less weight; starting weights fill in", () => {
  const start = () => 100;
  const normal = generateSplitDay(base, commercial, "ppl", 0, { seed: "l", start });
  const light = generateSplitDay(base, commercial, "ppl", 0, { seed: "l", start, lighter: true });
  const lift = normal.exercises.find((e) => e.target_weight !== null)!;
  const same = light.exercises.find((e) => e.exercise_id === lift.exercise_id)!;
  assert.equal(lift.target_weight, 100);
  assert.equal(same.target_weight, 90);
  assert.ok(same.sets < lift.sets);
});

import { TARGETS, splitForTarget } from "../src/lib/targets";
import { SPLITS_BY_ID } from "../src/lib/splits";

test("every target points at real exercises and splits, and has a split for 2 to 6 days or a fallback", () => {
  for (const t of TARGETS) {
    for (const id of t.favour) assert.ok(EXERCISES_BY_ID[id], `${t.id}: ${id}`);
    for (const id of t.splits) assert.ok(SPLITS_BY_ID[id], `${t.id}: ${id}`);
  }
  assert.equal(splitForTarget("powerlifter", 4, SPLITS_BY_ID), "strength_four");
  assert.equal(splitForTarget("classic_bodybuilder", 6, SPLITS_BY_ID), "arnold");
  assert.equal(splitForTarget("lower_body", 3, SPLITS_BY_ID), "lower_focus");
});

test("a target's signature exercises are favoured", () => {
  const plain = ids(generateSplitDay({ ...base, goal: "strength" }, commercial, "upper_lower", 1, { seed: "t" }));
  const strongman = ids(generateSplitDay({ ...base, goal: "strength", target: "strongman" }, commercial, "upper_lower", 1, { seed: "t" }));
  const fav = TARGETS.find((t) => t.id === "strongman")!.favour;
  assert.ok(strongman.filter((id) => fav.includes(id)).length > plain.filter((id) => fav.includes(id)).length, strongman.join(", "));
});
