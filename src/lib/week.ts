/** A week's training summed up, Monday to Sunday, with the week before for comparison. */

import { setCount, setsBetween, startOfWeek, workoutVolume, type WorkoutLog } from "./history";
import { newRecords } from "./progress";
import type { Muscle, Units } from "./types";

const DAY = 86400000;

export interface WeekTotals {
  workouts: number;
  days: number;
  minutes: number;
  volume: number;
  kcal: number;
  sets: number;
  muscles: Record<Muscle, number>;
}

export interface WeekSummary extends WeekTotals {
  start: number;
  /** Start of the next week (exclusive end). */
  end: number;
  logs: WorkoutLog[];
  /** New records set this week, each with the date it was set. */
  records: { text: string; date: string }[];
  previous: WeekTotals;
}

/** Start of the week a given number of weeks from the one containing `now` (0 = this week, -1 = last). */
export function weekStart(now: number, offset = 0): number {
  // Step by days, then snap, so daylight-saving changes don't shift the week.
  return startOfWeek(startOfWeek(now) + offset * 7 * DAY + 3 * DAY);
}

function totals(logs: WorkoutLog[], from: number, to: number, unit: Units): WeekTotals & { logs: WorkoutLog[] } {
  const inWeek = logs.filter((l) => l.finished_at >= from && l.finished_at < to).sort((a, b) => a.finished_at - b.finished_at);
  return {
    logs: inWeek,
    workouts: inWeek.length,
    days: new Set(inWeek.map((l) => l.date)).size,
    minutes: inWeek.reduce((n, l) => n + Math.round((l.finished_at - l.started_at) / 60000), 0),
    volume: inWeek.reduce((n, l) => n + workoutVolume(l, unit), 0),
    kcal: inWeek.reduce((n, l) => n + (l.kcal ?? 0), 0),
    sets: inWeek.reduce((n, l) => n + setCount(l), 0),
    muscles: setsBetween(logs, from, to),
  };
}

export function weekSummary(logs: WorkoutLog[], start: number, unit: Units): WeekSummary {
  const end = startOfWeek(start + 10 * DAY);
  const prevStart = startOfWeek(start - 3 * DAY);
  const cur = totals(logs, start, end, unit);
  const { logs: _prevLogs, ...previous } = totals(logs, prevStart, start, unit);
  void _prevLogs;
  const records = cur.logs.flatMap((log) =>
    newRecords(logs.filter((l) => l.finished_at < log.finished_at), log, unit).map((text) => ({ text, date: log.date })),
  );
  return { ...cur, start, end, records, previous };
}
