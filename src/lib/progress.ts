/**
 * Progress and personal records for one exercise, worked out from the workout log.
 */

import { EXERCISES_BY_ID } from "./exercises";
import type { LoggedSet, WorkoutLog } from "./history";
import type { Units } from "./types";

/**
 * Estimated one-rep max (Epley). Only sets of 1 to 12 reps give a usable
 * estimate; higher-rep sets return null.
 */
export function estimate1RM(weight: number, reps: number): number | null {
  if (weight <= 0 || reps < 1 || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

const factor = (from: Units, to: Units) => (from === to ? 1 : from === "kg" ? 2.20462 : 1 / 2.20462);
const round = (n: number) => Math.round(n * 10) / 10;

export type ProgressKind = "weighted" | "reps" | "hold" | "cardio";

/** How an exercise's progress is measured. */
export function progressKind(exerciseId: string, logs: WorkoutLog[] = []): ProgressKind {
  const ex = EXERCISES_BY_ID[exerciseId];
  if (ex?.pattern === "cardio" || ex?.muscle === "cardio") return "cardio";
  if (ex?.hold) return "hold";
  const anyWeight = logs.some((l) =>
    l.exercises.some((e) => e.exercise_id === exerciseId && e.sets.some((s) => (s.weight ?? 0) > 0)),
  );
  return anyWeight || (ex?.requires.length ?? 0) > 0 ? "weighted" : "reps";
}

/** One workout's result for one exercise. */
export interface SessionPoint {
  log_id: string;
  date: string;
  finished_at: number;
  /** The set with the highest estimated max (weighted), or most reps/longest hold. */
  best: LoggedSet;
  /** Estimated one-rep max of the best set, in the display unit. Null when none. */
  e1rm: number | null;
  /** Weight × reps for the exercise that day, display unit. */
  volume: number;
  /** The number charted: e1RM, top weight, reps, seconds or minutes. */
  value: number;
}

/** Every workout that included this exercise, oldest first. */
export function exerciseSessions(logs: WorkoutLog[], exerciseId: string, unit: Units): SessionPoint[] {
  const kind = progressKind(exerciseId, logs);
  const out: SessionPoint[] = [];
  for (const log of [...logs].sort((a, b) => a.finished_at - b.finished_at)) {
    const ex = log.exercises.find((e) => e.exercise_id === exerciseId);
    if (!ex || !ex.sets.length) continue;
    const f = factor(log.unit, unit);
    const sets = ex.sets.map((s) => ({ weight: s.weight === null ? null : round(s.weight * f), reps: s.reps }));
    let best = sets[0];
    let e1rm: number | null = null;
    for (const s of sets) {
      if (kind === "weighted") {
        const e = estimate1RM(s.weight ?? 0, s.reps);
        const bestE = estimate1RM(best.weight ?? 0, best.reps);
        if ((e ?? 0) > (bestE ?? 0) || (e === bestE && (s.weight ?? 0) > (best.weight ?? 0))) best = s;
      } else if (s.reps > best.reps) best = s;
    }
    if (kind === "weighted") e1rm = estimate1RM(best.weight ?? 0, best.reps);
    const volume = Math.round(sets.reduce((n, s) => n + (s.weight ?? 0) * s.reps, 0));
    const value =
      kind === "weighted"
        ? round(e1rm ?? Math.max(...sets.map((s) => s.weight ?? 0)))
        : kind === "hold"
          ? best.reps * 5
          : best.reps;
    out.push({ log_id: log.id, date: log.date, finished_at: log.finished_at, best, e1rm: e1rm === null ? null : round(e1rm), volume, value });
  }
  return out;
}

export interface PersonalRecord {
  label: string;
  value: string;
  date: string;
}

/** Personal records for an exercise, in the display unit. Empty when never done. */
export function personalRecords(logs: WorkoutLog[], exerciseId: string, unit: Units): PersonalRecord[] {
  const sessions = exerciseSessions(logs, exerciseId, unit);
  if (!sessions.length) return [];
  const kind = progressKind(exerciseId, logs);
  const top = <T,>(pick: (s: SessionPoint) => T | null, better: (a: T, b: T) => boolean) => {
    let found: { v: T; s: SessionPoint } | null = null;
    for (const s of sessions) {
      const v = pick(s);
      if (v !== null && (!found || better(v, found.v))) found = { v, s };
    }
    return found;
  };
  const out: PersonalRecord[] = [];
  if (kind === "weighted") {
    const heaviest = top(
      (s) => {
        const log = logs.find((l) => l.id === s.log_id)!;
        const f = factor(log.unit, unit);
        const sets = log.exercises.find((e) => e.exercise_id === exerciseId)!.sets;
        const w = Math.max(...sets.map((x) => (x.weight ?? 0) * f));
        if (w <= 0) return null;
        const reps = Math.max(...sets.filter((x) => (x.weight ?? 0) * f >= w - 0.01).map((x) => x.reps));
        return { w: round(w), reps };
      },
      (a, b) => a.w > b.w || (a.w === b.w && a.reps > b.reps),
    );
    if (heaviest) out.push({ label: "Heaviest set", value: `${heaviest.v.w} ${unit} × ${heaviest.v.reps}`, date: heaviest.s.date });
    const e1 = top((s) => s.e1rm, (a, b) => a > b);
    if (e1) out.push({ label: "Estimated max", value: `${Math.round(e1.v)} ${unit}`, date: e1.s.date });
    const vol = top((s) => (s.volume > 0 ? s.volume : null), (a, b) => a > b);
    if (vol) out.push({ label: "Most weight in a workout", value: `${vol.v.toLocaleString()} ${unit}`, date: vol.s.date });
  } else if (kind === "hold") {
    const t = top((s) => s.value, (a, b) => a > b);
    if (t) out.push({ label: "Longest hold", value: `${t.v} sec`, date: t.s.date });
  } else if (kind === "cardio") {
    const t = top((s) => s.value, (a, b) => a > b);
    if (t) out.push({ label: "Longest session", value: `${t.v} min`, date: t.s.date });
    let far: { d: number; date: string } | null = null;
    for (const l of logs)
      for (const e of l.exercises)
        if (e.exercise_id === exerciseId && e.distance) {
          const d = round(e.distance * (l.unit === unit ? 1 : l.unit === "kg" ? 0.621371 : 1.609344));
          if (!far || d > far.d) far = { d, date: l.date };
        }
    if (far) out.push({ label: "Farthest", value: `${far.d} ${unit === "lb" ? "mi" : "km"}`, date: far.date });
  } else {
    const t = top((s) => s.value, (a, b) => a > b);
    if (t) out.push({ label: "Most reps in a set", value: `${t.v}`, date: t.s.date });
  }
  return out;
}

/**
 * Records a workout set, compared with every workout before it. Used to
 * announce new records when a workout is finished.
 */
export function newRecords(before: WorkoutLog[], workout: WorkoutLog, unit: Units): string[] {
  const out: string[] = [];
  for (const ex of workout.exercises) {
    const name = EXERCISES_BY_ID[ex.exercise_id]?.name ?? ex.exercise_id;
    const prior = exerciseSessions(before, ex.exercise_id, unit);
    if (!prior.length) continue; // A first attempt is a baseline, not a record.
    const now = exerciseSessions([workout], ex.exercise_id, unit)[0];
    if (!now) continue;
    const kind = progressKind(ex.exercise_id, [...before, workout]);
    if (kind === "weighted") {
      const f = factor(workout.unit, unit);
      const heaviestNow = Math.max(...ex.sets.map((s) => (s.weight ?? 0) * f));
      const heaviestBefore = Math.max(
        ...before.flatMap((l) =>
          l.exercises.filter((e) => e.exercise_id === ex.exercise_id).flatMap((e) => e.sets.map((s) => (s.weight ?? 0) * factor(l.unit, unit))),
        ),
      );
      const bestE1Before = Math.max(...prior.map((p) => p.e1rm ?? 0));
      if (heaviestNow > heaviestBefore + 0.01) out.push(`${name}: heaviest set, ${round(heaviestNow)} ${unit}`);
      else if ((now.e1rm ?? 0) > bestE1Before + 0.01) out.push(`${name}: best estimated max, ${Math.round(now.e1rm!)} ${unit}`);
      else {
        // Most reps at a weight: more reps than ever logged at that weight or heavier.
        const priorSets = before.flatMap((l) =>
          l.exercises.filter((e) => e.exercise_id === ex.exercise_id).flatMap((e) => e.sets.map((s) => ({ w: (s.weight ?? 0) * factor(l.unit, unit), r: s.reps }))),
        );
        let best: { w: number; r: number } | null = null;
        for (const s of ex.sets) {
          const w = (s.weight ?? 0) * f;
          const atOrAbove = priorSets.filter((p) => p.w >= w - 0.01);
          if (w > 0 && atOrAbove.length && s.reps > Math.max(...atOrAbove.map((p) => p.r)) && (!best || w > best.w)) best = { w, r: s.reps };
        }
        if (best) out.push(`${name}: most reps at ${round(best.w)} ${unit}, ${best.r}`);
      }
    } else {
      if (kind === "cardio" && ex.distance) {
        const conv = (d: number, from: Units) => d * (from === unit ? 1 : from === "kg" ? 0.621371 : 1.609344);
        const farBefore = Math.max(
          0,
          ...before.flatMap((l) => l.exercises.filter((e) => e.exercise_id === ex.exercise_id && e.distance).map((e) => conv(e.distance!, l.unit))),
        );
        const d = conv(ex.distance, workout.unit);
        if (farBefore > 0 && d > farBefore + 0.001) out.push(`${name}: farthest, ${round(d)} ${unit === "lb" ? "mi" : "km"}`);
      }
      const bestBefore = Math.max(...prior.map((p) => p.value));
      if (now.value > bestBefore) {
        const what = kind === "hold" ? `longest hold, ${now.value} sec` : kind === "cardio" ? `longest session, ${now.value} min` : `most reps, ${now.value}`;
        out.push(`${name}: ${what}`);
      }
    }
  }
  return out;
}

/** The heaviest weight ever logged for an exercise, in the display unit. 0 when none. */
export function heaviestLogged(logs: WorkoutLog[], exerciseId: string, unit: Units): number {
  let max = 0;
  for (const l of logs)
    for (const e of l.exercises)
      if (e.exercise_id === exerciseId) for (const s of e.sets) max = Math.max(max, (s.weight ?? 0) * factor(l.unit, unit));
  return round(max);
}

/**
 * The fewest reps at this weight that would beat the best estimated max.
 * Null when it would take more than 12 reps (lift heavier instead) or there is no record yet.
 */
export function repsToBeat(bestE1rm: number | null, weight: number): number | null {
  if (!bestE1rm || weight <= 0) return null;
  for (let r = 1; r <= 12; r++) if ((estimate1RM(weight, r) ?? 0) > bestE1rm + 0.01) return r;
  return null;
}

/** What to show beside an exercise during a workout: the record to beat. */
export function recordToBeat(logs: WorkoutLog[], exerciseId: string, unit: Units) {
  const sessions = exerciseSessions(logs, exerciseId, unit);
  if (!sessions.length) return null;
  const kind = progressKind(exerciseId, logs);
  const records = personalRecords(logs, exerciseId, unit);
  const bestE1rm = Math.max(0, ...sessions.map((s) => s.e1rm ?? 0)) || null;
  const bestValue = Math.max(...sessions.map((s) => s.value));
  return { kind, records, bestE1rm, bestValue, heaviest: heaviestLogged(logs, exerciseId, unit) };
}
