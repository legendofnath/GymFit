/**
 * The week planned ahead: which split day falls on which weekday, with its
 * exercises already chosen. The member can rebuild one day or the whole week.
 */

import { generateSplitDay, type GeneratorContext, type GeneratorProfile } from "./generator";
import { SPLITS_BY_ID } from "./splits";
import type { PlanDay } from "./types";

export interface PlannedDay {
  /** 0 = Monday … 6 = Sunday */
  weekday: number;
  day: PlanDay;
  /** Set once the workout is finished and logged. */
  log_id?: string;
}

export interface WeekPlanState {
  /** Monday 00:00 local of the planned week. */
  week_start: number;
  split: string;
  gymId: string;
  days: PlannedDay[];
}

/** Training days spread across the week, Monday first. */
export function defaultWeekdays(n: number): number[] {
  const table: Record<number, number[]> = {
    1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6],
  };
  return table[Math.min(7, Math.max(1, Math.round(n)))];
}

/**
 * Weekdays for n training days when planning from `from` (0 = Monday) onward.
 * From Monday it is the usual spread; later in the week the days left are
 * spread out, and fewer days are planned if fewer remain.
 */
export function weekdaysFrom(n: number, from: number): number[] {
  if (from <= 0) return defaultWeekdays(n);
  const left = 7 - from;
  const count = Math.min(Math.max(1, Math.round(n)), left);
  return Array.from({ length: count }, (_, k) => from + Math.floor((k * left) / count));
}

/**
 * Plan a week starting from a split day (usually the recommended next day),
 * avoiding repeats across the week.
 */
export function buildWeekPlan(
  profile: GeneratorProfile,
  available: ReadonlySet<string>,
  splitId: string,
  startDayIndex: number,
  weekStart: number,
  gymId: string,
  ctx: GeneratorContext = {},
  fromWeekday = 0,
  chosenDays?: number[],
): WeekPlanState {
  const split = SPLITS_BY_ID[splitId];
  // The member's own training days, from today on; otherwise spread out.
  const own = chosenDays?.filter((d) => d >= fromWeekday).sort((a, b) => a - b);
  const weekdays = own && own.length ? own : weekdaysFrom(profile.days_per_week, fromWeekday);
  const recent = [...(ctx.recent ?? [])];
  const days: PlannedDay[] = weekdays.map((weekday, i) => {
    const day = generateSplitDay(profile, available, splitId, (startDayIndex + i) % split.days.length, { ...ctx, recent, seed: `${ctx.seed ?? ""}${i}` });
    recent.unshift(...day.exercises.map((e) => e.exercise_id));
    return { weekday, day };
  });
  return { week_start: weekStart, split: splitId, gymId, days };
}

/** Rebuild one planned day with fresh exercises, keeping its split day and weekday. */
export function rebuildDay(
  plan: WeekPlanState,
  index: number,
  profile: GeneratorProfile,
  available: ReadonlySet<string>,
  ctx: GeneratorContext = {},
): WeekPlanState {
  const old = plan.days[index];
  const others = plan.days.filter((_, i) => i !== index).flatMap((d) => d.day.exercises.map((e) => e.exercise_id));
  const day = generateSplitDay(profile, available, plan.split, old.day.day_index ?? 0, {
    ...ctx,
    // Avoid this day's old picks and what the rest of the week already uses.
    recent: [...old.day.exercises.map((e) => e.exercise_id), ...others, ...(ctx.recent ?? [])],
  });
  return { ...plan, days: plan.days.map((d, i) => (i === index ? { weekday: d.weekday, day } : d)) };
}

/** Move a planned day to another weekday; a day already there swaps places. */
export function moveDay(plan: WeekPlanState, index: number, weekday: number): WeekPlanState {
  const from = plan.days[index].weekday;
  return {
    ...plan,
    days: plan.days
      // Order is kept so indices stay stable; screens sort by weekday to show it.
      .map((d, i) => (i === index ? { ...d, weekday } : d.weekday === weekday ? { ...d, weekday: from } : d)),
  };
}
