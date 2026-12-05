/**
 * Starting weights for exercises never logged. They come from four benchmark
 * lifts, each a weight the member can do for about 8 reps: bench press, squat,
 * deadlift and overhead press. Benchmarks the member enters are used as given;
 * missing ones are estimated from body weight, sex and experience. Once an
 * exercise is logged, its own history takes over.
 */

import { EXERCISES_BY_ID } from "./exercises";
import type { Units } from "./types";
import { weightKind, weightOptions } from "./weights";

export type Anchor = "bench" | "squat" | "deadlift" | "ohp";
export type Anchors = Partial<Record<Anchor, number>>;

export const ANCHOR_NAME: Record<Anchor, string> = {
  bench: "Bench press",
  squat: "Squat",
  deadlift: "Deadlift",
  ohp: "Overhead press",
};

/** About an 8-rep working weight, as a share of body weight, by experience (new, 1+ years, several years). */
const STANDARD: Record<"male" | "female", Record<Anchor, [number, number, number]>> = {
  male: { bench: [0.5, 0.8, 1.05], squat: [0.65, 1.0, 1.4], deadlift: [0.8, 1.25, 1.7], ohp: [0.33, 0.5, 0.68] },
  female: { bench: [0.3, 0.5, 0.68], squat: [0.45, 0.75, 1.05], deadlift: [0.6, 0.95, 1.3], ohp: [0.2, 0.32, 0.44] },
};

/** Benchmarks in kg: the member's own where given, estimates otherwise. */
export function resolveAnchors(
  givenKg: Anchors | undefined,
  body: { weight_kg: number | null; sex: "female" | "male" | "unspecified" } | null,
  experience: 1 | 2 | 3,
): Record<Anchor, number> {
  const sex = body?.sex ?? "unspecified";
  const bw = body?.weight_kg ?? (sex === "female" ? 65 : sex === "male" ? 80 : 72);
  const ratio = (a: Anchor) =>
    sex === "unspecified"
      ? (STANDARD.male[a][experience - 1] + STANDARD.female[a][experience - 1]) / 2
      : STANDARD[sex][a][experience - 1];
  const out = {} as Record<Anchor, number>;
  for (const a of Object.keys(ANCHOR_NAME) as Anchor[]) out[a] = givenKg?.[a] ?? bw * ratio(a);
  return out;
}

/** Which benchmark an exercise follows, and what share of it. Per hand for dumbbells and kettlebells. */
function rule(exerciseId: string): [Anchor, number] | null {
  const ex = EXERCISES_BY_ID[exerciseId];
  if (!ex || !ex.requires.length || ex.kind === "cardio" || ex.hold) return null;
  const k = weightKind(exerciseId);
  const id = ex.id;
  const per = (dumbbell: number, barbell: number, machine: number, cable = machine * 0.35): number =>
    k === "dumbbell" || k === "kettlebell" ? dumbbell : k === "barbell" || k === "ez_bar" || k === "fixed_barbell" ? barbell : k === "stack" && ex.requires.includes("cable_station") ? cable : machine;

  switch (ex.pattern) {
    case "h_push":
      return ["bench", per(0.38, id.includes("incline") ? 0.8 : id.includes("close") ? 0.85 : 1, 0.9)];
    case "v_push":
      return ["ohp", per(0.4, 1, 0.9)];
    case "squat":
      if (k === "plates") return ["squat", id.includes("leg_press") ? 1.6 : 0.9];
      return ["squat", per(0.3, id.includes("front") || id.includes("zercher") ? 0.8 : 1, 0.85)];
    case "lunge":
      return ["squat", per(0.2, 0.45, 0.5)];
    case "hinge":
      if (ex.muscle === "glutes") return ["squat", per(0.35, 0.9, 0.9, 0.3)];
      if (/romanian|stiff|good_morning|single_leg/.test(id)) return ["deadlift", per(0.25, 0.6, 0.6)];
      if (id.includes("swing")) return ["deadlift", 0.22];
      return ["deadlift", per(0.3, id.includes("rack") ? 1.1 : 1, 0.8)];
    case "h_pull":
      return ["bench", per(0.35, 0.75, 0.7)];
    case "v_pull":
      return ["bench", per(0.3, 0.6, 0.65)];
    case "carry":
      return ["deadlift", per(0.3, 0.7, 0.7)];
    case "core":
      return k === "stack" || k === "plates" ? ["bench", 0.35] : null;
    case "isolation":
      switch (ex.muscle) {
        case "biceps":
          return ["bench", per(0.14, 0.35, 0.3, 0.2)];
        case "triceps":
          return ["bench", per(0.12, 0.35, 0.3, 0.25)];
        case "shoulders":
          return ["ohp", per(0.15, 0.4, 0.4, 0.1)];
        case "chest":
          return ["bench", per(0.15, 0.5, 0.5, 0.15)];
        case "back":
          return ["deadlift", per(0.25, 0.6, 0.5)];
        case "quads":
          return ["squat", per(0.15, 0.4, 0.45)];
        case "hamstrings":
          return ["squat", per(0.12, 0.35, 0.35, 0.12)];
        case "glutes":
          return ["squat", per(0.15, 0.4, 0.3, 0.1)];
        case "calves":
          return ["squat", per(0.2, 0.6, 0.8)];
        default:
          return null;
      }
    default:
      return null;
  }
}

/** Snap to the nearest weight the picker offers for this exercise. */
function snap(exerciseId: string, value: number, unit: Units): number | null {
  const opts = weightOptions(exerciseId, unit).map((o) => Number(o.value)).filter((v) => v > 0);
  if (!opts.length) return null;
  return opts.reduce((best, v) => (Math.abs(v - value) < Math.abs(best - value) ? v : best), opts[0]);
}

/** A suggested starting weight in the member's units, or null when it doesn't apply. */
export function startingWeight(exerciseId: string, anchorsKg: Record<Anchor, number>, unit: Units): number | null {
  const r = rule(exerciseId);
  if (!r) return null;
  const kg = anchorsKg[r[0]] * r[1];
  const value = unit === "lb" ? kg * 2.20462 : kg;
  return snap(exerciseId, value, unit);
}
