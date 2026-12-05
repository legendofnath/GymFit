/** Blank set rows for a planned exercise, ready to fill in during a workout. */

import { EXERCISES_BY_ID } from "./exercises";
import type { SetEntry } from "./store";
import type { PlanExercise } from "./types";

/** Holds are logged in seconds; one rep of a hold is 5 seconds. */
export const isHold = (exerciseId: string) => Boolean(EXERCISES_BY_ID[exerciseId]?.hold);

export function blankEntries(item: PlanExercise): SetEntry[] {
  const weight = item.target_weight === null ? "" : String(item.target_weight);
  const hold = isHold(item.exercise_id);
  return Array.from({ length: item.minutes ? 1 : item.sets }, () => ({
    weight,
    reps: item.minutes ? String(item.minutes) : item.reps ? String(item.reps[1] * (hold ? 5 : 1)) : "",
    ...(item.minutes ? { distance: "" } : {}),
    done: false,
  }));
}

export function blankSession(item: PlanExercise[]): Record<string, SetEntry[]> {
  return Object.fromEntries(item.map((e) => [e.exercise_id, blankEntries(e)]));
}
