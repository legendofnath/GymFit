import assert from "node:assert/strict";
import { test } from "node:test";
import { nextTarget } from "../src/lib/generator";
import { resolveAnchors, startingWeight } from "../src/lib/startweights";

const lbToKg = (lb: number) => lb / 2.20462;

test("benchmarks the member gives are used; the rest are estimated from body weight", () => {
  const a = resolveAnchors({ bench: lbToKg(185) }, { weight_kg: 80, sex: "male" }, 2);
  assert.equal(Math.round(a.bench * 2.20462), 185);
  assert.equal(Math.round(a.squat), 80);
});

test("starting weights follow the benchmark and snap to real weights", () => {
  const a = resolveAnchors({ bench: lbToKg(185), squat: lbToKg(225), deadlift: lbToKg(275), ohp: lbToKg(115) }, null, 2);
  assert.equal(startingWeight("barbell_bench_press", a, "lb"), 185);
  assert.equal(startingWeight("dumbbell_bench_press", a, "lb"), 70);
  assert.equal(startingWeight("leg_press", a, "lb"), 360);
  assert.equal(startingWeight("dumbbell_curl", a, "lb"), 25);
  assert.equal(startingWeight("plank", a, "lb"), null);
  assert.equal(startingWeight("treadmill_incline_walk", a, "lb"), null);
  // Never below the empty bar.
  const tiny = resolveAnchors({ bench: 10 }, null, 1);
  assert.equal(startingWeight("barbell_bench_press", tiny, "lb"), 45);
});

test("how a lift felt changes the next target", () => {
  assert.equal(nextTarget({ weight: 185, hit_top: false }, "lb"), 185);
  assert.equal(nextTarget({ weight: 185, hit_top: true }, "lb"), 190);
  assert.equal(nextTarget({ weight: 185, hit_top: false, feel: "easy" }, "lb"), 190);
  assert.equal(nextTarget({ weight: 185, hit_top: false, feel: "hard" }, "lb"), 180);
  assert.equal(nextTarget({ weight: 185, hit_top: true, feel: "hard" }, "lb"), 185);
});
