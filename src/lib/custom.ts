/** Workouts the member builds or saves themselves. */

import { EXERCISES_BY_ID } from "./exercises";
import { STYLE_FOR_GOAL, nextTarget, prescribe } from "./generator";
import type { Goal, LastResult, PlanDay, PlanExercise, Role, Units } from "./types";

export interface SavedWorkout {
  id: string;
  name: string;
  created_at: number;
  /** Sets, reps and rest as saved; target weights are worked out when started. */
  exercises: PlanExercise[];
}

/** A new exercise for a workout: sets, reps and rest that suit its role and the goal. */
export function itemFor(
  exerciseId: string,
  goal: Goal,
  units: Units,
  history: Record<string, LastResult>,
  start?: (id: string) => number | null,
): PlanExercise {
  const ex = EXERCISES_BY_ID[exerciseId];
  if (ex.kind === "cardio") {
    return { exercise_id: ex.id, role: "finisher", sets: 1, reps: null, minutes: 20, rest_seconds: 0, target_weight: null };
  }
  const role: Role = ex.tier === "main" ? "main" : ex.tier === "secondary" ? "secondary" : "accessory";
  return prescribe(ex, role, STYLE_FOR_GOAL[goal], units, history, undefined, { start });
}

/** A saved workout ready to train, with target weights from history or starting weights. */
export function dayFromSaved(
  saved: SavedWorkout,
  units: Units,
  history: Record<string, LastResult>,
  start?: (id: string) => number | null,
): PlanDay {
  return {
    focus: saved.name,
    exercises: saved.exercises
      .filter((e) => EXERCISES_BY_ID[e.exercise_id])
      .map((e) => ({
        ...e,
        swapped_from: undefined,
        target_weight: EXERCISES_BY_ID[e.exercise_id].requires.length && !e.minutes ? (nextTarget(history[e.exercise_id], units) ?? start?.(e.exercise_id) ?? null) : null,
      })),
  };
}

/** Save the shape of a workout (not its weights). */
export function toSaved(name: string, day: PlanDay, at: number): SavedWorkout {
  return {
    id: `t${at.toString(36)}`,
    name: name.trim() || day.focus,
    created_at: at,
    exercises: day.exercises.map((e) => ({ ...e, target_weight: null, swapped_from: undefined })),
  };
}

/** Move one item up (-1) or down (+1). */
export function moveItem<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
