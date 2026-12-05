import assert from "node:assert/strict";
import { test } from "node:test";
import { weightKind, weightOptions } from "../src/lib/weights";

test("each exercise gets the loading that matches its equipment", () => {
  assert.equal(weightKind("barbell_bench_press"), "barbell");
  assert.equal(weightKind("dumbbell_bench_press"), "dumbbell");
  assert.equal(weightKind("plank"), "added");
});

test("barbell weights step by 5 lb from the empty bar, and a value off the list is kept", () => {
  const o = weightOptions("barbell_bench_press", "lb", "187.5");
  assert.equal(o[1].value, "45");
  assert.equal(o[2].value, "50");
  assert.ok(o.some((x) => x.value === "187.5"));
  const i = o.findIndex((x) => x.value === "187.5");
  assert.equal(o[i - 1].value, "185");
});

test("body weight exercises start with body weight and offer added load", () => {
  const o = weightOptions("plank", "kg");
  assert.deepEqual(o[0], { value: "", label: "Body weight" });
  assert.equal(o[1].label, "+1 kg");
});

import { countOptions } from "../src/lib/weights";

test("rep, second and minute pickers, keeping an odd value", () => {
  assert.equal(countOptions("reps")[0], "1");
  assert.equal(countOptions("reps").at(-1), "50");
  assert.equal(countOptions("seconds")[1], "10");
  assert.ok(countOptions("seconds", "42").includes("42"));
  assert.ok(countOptions("minutes").includes("90"));
});
