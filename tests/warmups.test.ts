import assert from "node:assert/strict";
import { test } from "node:test";
import { EQUIPMENT_BY_ID } from "../src/lib/catalog";
import { WARMUPS, forMuscle, routineFor } from "../src/lib/warmups";
import type { Muscle } from "../src/lib/types";

const MUSCLES: Muscle[] = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core"];

test("every muscle has at least two warm-ups and one stretch", () => {
  for (const m of MUSCLES) {
    assert.ok(forMuscle(m, "warm-up").length >= 2, `${m} warm-ups`);
    assert.ok(forMuscle(m, "stretch").length >= 1, `${m} stretches`);
  }
});

test("ids are unique and equipment exists", () => {
  assert.equal(new Set(WARMUPS.map((w) => w.id)).size, WARMUPS.length);
  for (const w of WARMUPS) for (const n of w.needs ?? []) assert.ok(EQUIPMENT_BY_ID[n], `${w.id} needs ${n}`);
});

test("a routine covers every target muscle and skips missing equipment", () => {
  const r = routineFor(["chest", "shoulders", "triceps"], "warm-up", new Set());
  const covered = new Set(r.flatMap((w) => w.muscles));
  for (const m of ["chest", "shoulders", "triceps"]) assert.ok(covered.has(m as Muscle), m);
  assert.ok(r.every((w) => !w.needs));
  assert.ok(r.length <= 5);
});
