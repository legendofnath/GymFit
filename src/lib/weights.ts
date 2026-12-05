/**
 * The weights offered in the weight picker for an exercise, based on the
 * equipment it uses. Steps follow what gyms actually load: 5 lb on a barbell,
 * 2.5 lb on light dumbbells, the usual kettlebell sizes, and so on.
 */

import { EXERCISES_BY_ID } from "./exercises";
import type { Units } from "./types";

export type WeightKind = "dumbbell" | "kettlebell" | "barbell" | "ez_bar" | "fixed_barbell" | "plates" | "stack" | "added";

const BARBELL = ["barbell", "trap_bar", "safety_squat_bar", "cambered_bar", "smith_machine", "landmine"];
const PLATES = ["leg_press", "hack_squat", "plate_loaded_press", "belt_squat", "pendulum_squat", "hip_thrust_machine", "chest_supported_row", "sled", "weight_plates"];
const STACK = [
  "cable_station", "lat_pulldown", "seated_cable_row", "leg_extension", "leg_curl", "chest_press_machine", "shoulder_press_machine",
  "pec_deck", "assisted_pull_up", "calf_raise_machine", "ab_crunch_machine", "hip_abductor", "incline_press_machine",
  "glute_kickback_machine", "seated_leg_curl", "seated_calf_raise", "preacher_curl_machine", "triceps_machine", "lateral_raise_machine",
];

/** Which kind of loading an exercise uses. */
export function weightKind(exerciseId: string): WeightKind {
  const req = EXERCISES_BY_ID[exerciseId]?.requires ?? [];
  const has = (ids: string[]) => req.some((r) => ids.includes(r));
  if (has(["kettlebells"])) return "kettlebell";
  if (has(["dumbbells"])) return "dumbbell";
  if (has(["fixed_barbells"])) return "fixed_barbell";
  if (has(["ez_bar"])) return "ez_bar";
  if (has(BARBELL)) return "barbell";
  if (has(PLATES)) return "plates";
  if (has(STACK)) return "stack";
  return "added";
}

const range = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let v = from; v <= to + 1e-9; v += step) out.push(Math.round(v * 10) / 10);
  return out;
};

const LISTS: Record<Units, Record<WeightKind, number[]>> = {
  lb: {
    dumbbell: [...range(2.5, 25, 2.5), ...range(30, 150, 5)],
    kettlebell: [9, 13, 18, 26, 35, 44, 53, 62, 70, 80, 88, 97, 106],
    barbell: range(45, 700, 5),
    ez_bar: range(20, 200, 5),
    fixed_barbell: range(20, 120, 10),
    plates: [...range(0, 100, 5), ...range(110, 1000, 10)],
    stack: range(5, 400, 5),
    added: [...range(2.5, 25, 2.5), ...range(30, 200, 5)],
  },
  kg: {
    dumbbell: [...range(1, 10, 1), ...range(12, 60, 2)],
    kettlebell: [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48],
    barbell: range(20, 320, 2.5),
    ez_bar: range(10, 100, 2.5),
    fixed_barbell: range(10, 55, 5),
    plates: [...range(0, 50, 2.5), ...range(55, 450, 5)],
    stack: range(2.5, 180, 2.5),
    added: [...range(1, 10, 1), ...range(12.5, 100, 2.5)],
  },
};

/**
 * Picker options for an exercise. "" is body weight only (no added load).
 * A value already entered that isn't on the list is kept, in order.
 */
export function weightOptions(exerciseId: string, unit: Units, current?: string): { value: string; label: string }[] {
  const kind = weightKind(exerciseId);
  const list = [...LISTS[unit][kind]];
  const cur = Number(current);
  if (current && cur > 0 && !list.includes(cur)) {
    list.push(cur);
    list.sort((a, b) => a - b);
  }
  const opts = list.map((v) => ({ value: String(v), label: `${v} ${unit}` }));
  if (kind === "added") return [{ value: "", label: "Body weight" }, ...opts.map((o) => ({ ...o, label: `+${o.label}` }))];
  return [{ value: "", label: "Choose" }, ...opts];
}

/**
 * Picker options for reps, hold seconds or cardio minutes. A value already
 * entered that isn't on the list is kept, in order.
 */
export function countOptions(kind: "reps" | "seconds" | "minutes", current?: string): string[] {
  const list =
    kind === "seconds"
      ? range(5, 300, 5)
      : kind === "minutes"
        ? [...range(1, 60, 1), ...range(65, 180, 5)]
        : [...range(1, 30, 1), 35, 40, 45, 50];
  const cur = Number(current);
  if (current && cur > 0 && !list.includes(cur)) {
    list.push(cur);
    list.sort((a, b) => a - b);
  }
  return list.map(String);
}

/** Distance picker: miles for lb users, kilometres for kg users. */
export function distanceOptions(unit: Units, current?: string): string[] {
  const list = [...range(0.1, 10, 0.1), ...range(10.5, 30, 0.5), ...range(31, 50, 1)];
  const cur = Number(current);
  if (current && cur > 0 && !list.includes(cur)) {
    list.push(cur);
    list.sort((a, b) => a - b);
  }
  void unit;
  return list.map(String);
}

export const distanceUnit = (unit: Units) => (unit === "lb" ? "mi" : "km");

/** Minutes per mile or kilometre, as "9:30". Null without both numbers. */
export function pace(minutes: number, distance: number): string | null {
  if (!(minutes > 0) || !(distance > 0)) return null;
  const secs = Math.round((minutes * 60) / distance);
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
}
