/** Turning a finished workout into editable fields and back. */

import { EXERCISES_BY_ID } from "./exercises";
import { estimateKcal, localDate, type WorkoutLog } from "./history";

export type Draft = { date: string; start: string; end: string; exercises: DraftExercise[] };
export type DraftSet = { weight: string; reps: string };
export type DraftExercise = {
  distance?: string; exercise_id: string; minutes: number | null; reps: [number, number] | null; role?: WorkoutLog["exercises"][number]["role"]; sets: DraftSet[] };

const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const isHold = (id: string) => Boolean(EXERCISES_BY_ID[id]?.hold);

/**
 * Turn the editor's fields back into a workout. Returns an error message
 * instead when something doesn't add up.
 */
export function buildEdited(
  log: WorkoutLog,
  draft: Draft,
  weightKg: number | null | undefined,
  now: number,
): WorkoutLog | string {
  const [y, m, d] = draft.date.split("-").map(Number);
  const at = (t: string) => {
    const [h, mi] = t.split(":").map(Number);
    return new Date(y, m - 1, d, h, mi).getTime();
  };
  if (!y || !draft.start || !draft.end) return "Enter the date, start time and finish time.";
  const started_at = at(draft.start);
  let finished_at = at(draft.end);
  // A finish time earlier than the start means the workout ran past midnight.
  if (finished_at <= started_at) finished_at += 24 * 3600000;
  const minutes = Math.round((finished_at - started_at) / 60000);
  if (minutes > 6 * 60) return "A workout can't run longer than 6 hours. Check the start and finish times.";
  if (finished_at > now + 60000) return "The finish time is in the future.";
  const exercises = draft.exercises
    .map((ex) => ({
      exercise_id: ex.exercise_id,
      role: ex.role,
      reps: ex.reps,
      // Cardio's minutes follow what was entered.
      minutes: ex.minutes ? Number(ex.sets[0]?.reps) || ex.minutes : null,
      ...(ex.minutes ? { distance: Number(ex.distance) || null } : {}),
      sets: ex.sets
        .map((s) => {
          const n = Number(s.reps) || 0;
          return {
            weight: s.weight.trim() === "" ? null : Number(s.weight) || null,
            reps: !ex.minutes && isHold(ex.exercise_id) ? Math.max(n > 0 ? 1 : 0, Math.round(n / 5)) : n,
          };
        })
        .filter((s) => s.reps > 0),
    }))
    .filter((ex) => ex.sets.length > 0);
  if (!exercises.length) return "A workout needs at least one set. To remove it, delete the workout instead.";
  return {
    ...log,
    date: localDate(finished_at),
    started_at,
    finished_at,
    exercises,
    kcal: estimateKcal(log.goal, weightKg, minutes),
  };
}

export function toDraft(log: WorkoutLog): Draft {
  return {
    date: localDate(log.started_at),
    start: hhmm(log.started_at),
    end: hhmm(log.finished_at),
    exercises: log.exercises.map((ex) => ({
      exercise_id: ex.exercise_id,
      minutes: ex.minutes,
      reps: ex.reps,
      role: ex.role,
      ...(ex.minutes ? { distance: ex.distance ? String(ex.distance) : "" } : {}),
      sets: ex.sets.map((s) => ({
        weight: s.weight === null ? "" : String(s.weight),
        reps: String(!ex.minutes && isHold(ex.exercise_id) ? s.reps * 5 : s.reps),
      })),
    })),
  };
}


/** A blank entry for an exercise added to a past workout (one the member forgot to log). */
export function addedExercise(exerciseId: string): DraftExercise {
  const ex = EXERCISES_BY_ID[exerciseId];
  const cardio = ex?.pattern === "cardio";
  return {
    exercise_id: exerciseId,
    minutes: cardio ? 20 : null,
    reps: null,
    sets: cardio ? [{ weight: "", reps: "20" }] : [{ weight: "", reps: "" }],
  };
}
