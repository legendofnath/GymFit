/**
 * Rules for the workout in progress: the elapsed clock, and spotting a workout
 * that was left open without being finished.
 */

import type { Session } from "./store";

/** With nothing logged or timed for this long, the workout counts as left open. */
export const IDLE_LIMIT_MIN = 30;

/** A timer left running stops itself after this long, or twice its target if longer. */
export const TIMER_CAP_SECONDS = 600;

/** When a running exercise timer stops by itself, in case it is left running. */
export function timerEnd(s: Session): number | null {
  const t = s.timer;
  if (!t) return null;
  return t.started_at + Math.max(TIMER_CAP_SECONDS, t.target_seconds * 2) * 1000;
}

/** The last moment the member did anything in this workout. */
export function lastActive(s: Session): number | null {
  if (!s.started_at) return null;
  return Math.max(s.started_at, s.last_active_at ?? 0, s.timer?.started_at ?? 0);
}

/** True when the clock is running but nothing has happened for IDLE_LIMIT_MIN. */
export function isLeftOpen(s: Session, now: number): boolean {
  // A running exercise timer (a long cardio piece) counts as activity until it stops itself.
  const end = timerEnd(s);
  if (end !== null && now < end) return false;
  const last = lastActive(s);
  if (last === null) return false;
  return now - last > IDLE_LIMIT_MIN * 60000;
}

/** Seconds on the workout clock. A workout left open stops at its last activity. */
export function elapsedSeconds(s: Session, now: number): number {
  if (!s.started_at) return 0;
  const end = isLeftOpen(s, now) ? lastActive(s)! : now;
  return Math.max(0, Math.floor((end - s.started_at) / 1000));
}

/**
 * Turn a finish time the member typed ("HH:MM") into a timestamp. It is the
 * latest such time that is after the start and not in the future, so a workout
 * started before midnight can still finish after it. Null when impossible.
 */
export function finishTimeFrom(hhmm: string, startedAt: number, now: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  let t = d.getTime();
  if (t > now) t -= 24 * 3600000;
  return t > startedAt ? t : null;
}
