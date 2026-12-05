import assert from "node:assert/strict";
import { test } from "node:test";
import { describePlates, platesFor } from "../src/lib/plates";

test("plates per side for common barbell weights", () => {
  assert.deepEqual(platesFor(225, "lb").perSide, [45, 45]);
  assert.deepEqual(platesFor(185, "lb").perSide, [45, 25]);
  assert.deepEqual(platesFor(140, "lb").perSide, [45, 2.5]);
  assert.deepEqual(platesFor(45, "lb").perSide, []);
  assert.deepEqual(platesFor(100, "kg").perSide, [25, 15]);
  assert.equal(describePlates([45, 45, 10]), "2 × 45, 10");
});

test("a weight that can't be loaded exactly says how far short it is", () => {
  const p = platesFor(226, "lb");
  assert.equal(p.total, 225);
  assert.equal(p.short, 1);
});
