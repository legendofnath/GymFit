import { EXERCISES, EXERCISES_BY_ID } from "./exercises";
import { CALISTHENICS_KIT, GOALS } from "./goals";
import { TARGETS_BY_ID, type TargetId } from "./targets";
import { SPLITS_BY_ID, type Slot, type SplitDay, type Style } from "./splits";
import type {
  AvoidTag,
  Exercise,
  Feel,
  Goal,
  LastResult,
  Muscle,
  Variety,
  PlanDay,
  PlanExercise,
  Role,
  Units,
  WeekPlan,
} from "./types";

/** What the generator needs to know about the member. */
export interface GeneratorProfile {
  goal: Goal;
  experience: 1 | 2 | 3;
  days_per_week: number;
  session_minutes: number;
  avoid: AvoidTag[];
  units: Units;
  /** Most exercises in a session, not counting a cardio finisher. Unset means as many as fit. */
  max_exercises?: number;
  /** Muscles to give extra work. */
  focus?: Muscle[];
  /** How much workouts change from week to week. Balanced when unset. */
  variety?: Variety;
  /** Exercises never to suggest. */
  excluded?: string[];
  /** Exercises kept on a split day, keyed "split:dayIndex". */
  pins?: Record<string, string[]>;
  /** The specific target the member chose; its signature exercises get a boost. */
  target?: TargetId;
}

/** What the generator knows about recent training. */
export interface GeneratorContext {
  /** Last logged result per exercise, for target weights. */
  history?: Record<string, LastResult>;
  /** Exercise ids used in recent sessions, most recent first. Repeats are penalised. */
  recent?: string[];
  /** Changes tie-breaks between equally good choices. */
  seed?: string;
  /** Starting weight for an exercise never logged, in the member's units. */
  start?: (exerciseId: string) => number | null;
  /** A lighter (deload) session: fewer sets, about 10 percent less weight. */
  lighter?: boolean;
  /** Which split day this is, "split:dayIndex", for pinned exercises. Set by generateSplitDay. */
  pinKey?: string;
}

interface Scheme {
  sets: number;
  reps: [number, number];
  rest: number;
}

/** Sets, reps and rest by training style and the exercise's role in the session. */
export const PRESCRIPTION: Record<Style, Record<Exclude<Role, "finisher">, Scheme>> = {
  power: {
    main: { sets: 5, reps: [2, 4], rest: 180 },
    secondary: { sets: 4, reps: [4, 6], rest: 150 },
    accessory: { sets: 3, reps: [8, 12], rest: 75 },
  },
  strength: {
    main: { sets: 4, reps: [3, 6], rest: 180 },
    secondary: { sets: 3, reps: [6, 8], rest: 120 },
    accessory: { sets: 3, reps: [8, 12], rest: 75 },
  },
  hypertrophy: {
    main: { sets: 4, reps: [6, 10], rest: 120 },
    secondary: { sets: 3, reps: [8, 12], rest: 90 },
    accessory: { sets: 3, reps: [10, 15], rest: 60 },
  },
  conditioning: {
    main: { sets: 3, reps: [8, 12], rest: 75 },
    secondary: { sets: 3, reps: [10, 15], rest: 60 },
    accessory: { sets: 2, reps: [12, 20], rest: 45 },
  },
};

export const STYLE_FOR_GOAL: Record<Goal, Style> = Object.fromEntries(
  Object.entries(GOALS).map(([g, info]) => [g, info.style]),
) as Record<Goal, Style>;

const WARMUP_SECONDS = 5 * 60;
// Real gym time: about 50 seconds to do a set, and two and a half minutes per
// exercise to walk over, set up, load plates or wait for a machine.
const SECONDS_PER_SET = 50;
const SETUP_SECONDS = 150;
const MIN_EXERCISES = 3;
const FINISHER_MINUTES = 10;

/** Small deterministic hash in [0, 1), so the same seed gives the same session. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** True when the exercise can be done by this member with this equipment. */
export function isUsable(
  ex: Exercise,
  available: ReadonlySet<string>,
  profile: Pick<GeneratorProfile, "experience" | "avoid"> & Partial<Pick<GeneratorProfile, "excluded">>,
): boolean {
  if (profile.excluded?.includes(ex.id)) return false;
  if (ex.difficulty > profile.experience) return false;
  if (ex.avoid.some((tag) => profile.avoid.includes(tag))) return false;
  return ex.requires.every((item) => available.has(item));
}

/**
 * Target weight for the next session, from the last logged result and how it felt.
 * Every set at the top of the rep range, or "easy": add a step.
 * "Hard" without reaching the top: one step lighter. Otherwise stay.
 */
export function nextTarget(last: LastResult | undefined, units: Units): number | null {
  if (!last) return null;
  const step = units === "lb" ? 5 : 2.5;
  const feel: Feel | undefined = last.feel;
  if (feel === "hard") return last.hit_top ? last.weight : Math.max(step, last.weight - step);
  if (last.hit_top || feel === "easy") return last.weight + step;
  return last.weight;
}

/** A lighter version of a weight: about 90 percent, rounded to the unit's step. */
function lighterWeight(w: number, units: Units): number {
  const step = units === "lb" ? 5 : 2.5;
  return Math.max(step, Math.round((w * 0.9) / step) * step);
}

/** Reps limited to what the exercise suits. */
function fitReps(wanted: [number, number], ex: Exercise): [number, number] {
  const [lo, hi] = wanted;
  const [exLo, exHi] = ex.repRange;
  const a = Math.max(lo, exLo);
  const b = Math.min(hi, exHi);
  if (a <= b) return [a, b];
  return exHi < lo ? [Math.max(exLo, exHi - 4), exHi] : [exLo, Math.min(exHi, exLo + 4)];
}

export function prescribe(
  ex: Exercise,
  role: Role,
  style: Style,
  units: Units,
  history: Record<string, LastResult>,
  fixed?: Slot["scheme"],
  ctx: Pick<GeneratorContext, "start" | "lighter"> = {},
): PlanExercise {
  if (ex.kind === "cardio" || role === "finisher") {
    return {
      exercise_id: ex.id,
      role: "finisher",
      sets: 1,
      reps: null,
      minutes: style === "conditioning" ? 12 : FINISHER_MINUTES,
      rest_seconds: 0,
      target_weight: null,
    };
  }
  const base = PRESCRIPTION[style][role];
  const sets = fixed?.sets ?? base.sets;
  let target = ex.requires.length ? (nextTarget(history[ex.id], units) ?? ctx.start?.(ex.id) ?? null) : null;
  if (target !== null && ctx.lighter) target = lighterWeight(target, units);
  return {
    exercise_id: ex.id,
    role,
    sets: ctx.lighter ? Math.max(2, Math.round(sets * 0.6)) : sets,
    reps: fixed ? fixed.reps : fitReps(base.reps, ex),
    minutes: null,
    rest_seconds: base.rest,
    target_weight: target,
  };
}

export function itemSeconds(item: PlanExercise): number {
  return item.minutes ? item.minutes * 60 : item.sets * (SECONDS_PER_SET + item.rest_seconds) + SETUP_SECONDS;
}

/** Exercises a slot may use, before scoring. */
function candidates(slot: Slot, usable: Exercise[]): Exercise[] {
  if (slot.role === "finisher") return usable.filter((ex) => ex.kind === "cardio");
  const fits = (ex: Exercise, strict: boolean) =>
    ex.kind !== "cardio" &&
    (!slot.muscles || slot.muscles.includes(ex.muscle)) &&
    (!strict || !slot.patterns || slot.patterns.includes(ex.pattern));
  const strict = usable.filter((ex) => fits(ex, true));
  // If the gym cannot do the pattern, fall back to anything for the same muscles.
  return strict.length || !slot.muscles ? strict : usable.filter((ex) => fits(ex, false));
}

const TIER_FIT: Record<Exclude<Role, "finisher">, Record<Exercise["tier"], number>> = {
  main: { main: 4, secondary: 1, accessory: -6 },
  secondary: { main: 1, secondary: 3, accessory: -2 },
  accessory: { main: -4, secondary: 1, accessory: 3 },
};

/**
 * Score one exercise for one slot. Higher is better.
 * Staple choices and the right tier dominate; recent repeats, fatigue stacking and
 * poor rep-range fit are penalised; the seeded hash only breaks near-ties.
 */
export function scoreExercise(
  ex: Exercise,
  slot: Slot,
  style: Style,
  day: Exercise[],
  profile: Pick<GeneratorProfile, "experience"> & Partial<Pick<GeneratorProfile, "variety" | "focus" | "goal" | "target">>,
  recent: string[],
  seed: string,
): number {
  let score = ex.staple * 2;
  // Calisthenics: body weight, bars, rings and bands come first.
  if (profile.goal && GOALS[profile.goal].bodyweightFirst) {
    score += ex.requires.every((r) => CALISTHENICS_KIT.has(r)) ? 6 : -14;
  }
  if (profile.focus?.includes(ex.muscle)) score += 1;
  // Exercises the chosen kind of athlete is known for.
  if (profile.target && TARGETS_BY_ID[profile.target]?.favour.includes(ex.id)) score += 5;
  if (slot.role !== "finisher") {
    score += TIER_FIT[slot.role][ex.tier];
    const [lo, hi] = slot.scheme?.reps ?? PRESCRIPTION[style][slot.role].reps;
    const overlap = Math.min(hi, ex.repRange[1]) - Math.max(lo, ex.repRange[0]);
    if (overlap < 0) score -= 4;
    // Reward exercises that suit the whole wanted rep range, not just its edge.
    else score += 1.5 * (hi > lo ? overlap / (hi - lo) : 1);
  }
  const preferIndex = slot.prefer?.indexOf(ex.id) ?? -1;
  if (preferIndex >= 0) score += 10 - preferIndex;

  // Recently used. Steady keeps the same exercises so they can be progressed;
  // balanced keeps the main lifts and rotates accessories; fresh rotates everything.
  const uses = recent.filter((id) => id === ex.id).length;
  const variety = profile.variety ?? "balanced";
  const keyLift = slot.role === "main" || slot.role === "secondary";
  if (variety === "steady") score += Math.min(uses, 2) * 2;
  else if (variety === "balanced" && keyLift) score += Math.min(uses, 2) * 1.5;
  else score -= uses * 2.5;

  // Two very draining lifts in one session is rarely a good idea.
  if (ex.fatigue === 3 && day.some((d) => d.fatigue === 3) && preferIndex < 0) score -= 7;
  if (ex.fatigue === 3 && profile.experience === 1) score -= 2;

  // Spread the session across equipment rather than queueing at one station.
  const mainKit = ex.requires.at(-1);
  if (mainKit && day.filter((d) => d.requires.at(-1) === mainKit).length >= 1) score -= 1.5;

  // Do not train the same pattern twice at the same tier in one session.
  if (day.some((d) => d.pattern === ex.pattern && d.muscle === ex.muscle && d.tier === ex.tier && ex.pattern !== "isolation")) score -= 1;

  return score + hash(seed + ex.id) * 1.5;
}

const ROLE_ORDER: Record<Role, number> = { main: 0, secondary: 1, accessory: 2, finisher: 3 };

/** Build one split day. */
export function generateSplitDay(
  profile: GeneratorProfile,
  available: ReadonlySet<string>,
  splitId: string,
  dayIndex: number,
  ctx: GeneratorContext = {},
): PlanDay {
  const split = SPLITS_BY_ID[splitId] ?? SPLITS_BY_ID.full_body;
  const index = ((dayIndex % split.days.length) + split.days.length) % split.days.length;
  const day = split.days[index];
  const plan = buildDay(day, profile, available, { ...ctx, pinKey: `${split.id}:${index}` });
  return { ...plan, split: split.id, day_index: index };
}

function buildDay(
  template: SplitDay,
  profile: GeneratorProfile,
  available: ReadonlySet<string>,
  ctx: GeneratorContext,
): PlanDay {
  const style = template.style ?? STYLE_FOR_GOAL[profile.goal];
  const usable = EXERCISES.filter((ex) => isUsable(ex, available, profile));
  const recent = ctx.recent ?? [];
  const history = ctx.history ?? {};
  const seed = `${ctx.seed ?? ""}:${template.name}`;
  const pinned = new Set(ctx.pinKey ? (profile.pins?.[ctx.pinKey] ?? []) : []);

  const chosen: Exercise[] = [];
  const items: PlanExercise[] = [];
  const slots = [...template.slots];
  // Focus muscles trained this day get one more accessory exercise.
  const finisherAt = slots.findIndex((s) => s.role === "finisher");
  for (const m of profile.focus ?? []) {
    if (template.muscles.includes(m)) slots.splice(finisherAt < 0 ? slots.length : finisherAt, 0, { role: "accessory", muscles: [m] });
  }
  // Some goals end every day with cardio.
  if (GOALS[profile.goal].cardioEveryDay && !slots.some((s) => s.role === "finisher")) slots.push({ role: "finisher" });

  for (const slot of slots) {
    const pool = candidates(slot, usable).filter((ex) => !chosen.includes(ex));
    if (!pool.length) continue;
    let best = pool[0];
    let bestScore = -Infinity;
    for (const ex of pool) {
      // A pinned exercise always wins a slot it fits.
      const s = scoreExercise(ex, slot, style, chosen, profile, recent, seed) + (pinned.has(ex.id) ? 100 : 0);
      if (s > bestScore) {
        bestScore = s;
        best = ex;
      }
    }
    chosen.push(best);
    items.push(prescribe(best, slot.role, style, profile.units, history, slot.scheme, ctx));
  }

  // One signature exercise of the chosen target (a carry for strongman, a jump for an athlete),
  // if it suits the day: it trains today's muscles, or it's a carry, jump or slam that suits any day.
  const favour = profile.target ? TARGETS_BY_ID[profile.target]?.favour ?? [] : [];
  const anyDay = (ex: Exercise) => ex.pattern === "carry" || ex.avoid.includes("jumping") || ex.id === "sled_push";
  if (favour.length && chosen.filter((ex) => favour.includes(ex.id)).length < 2) {
    const signature = favour
      .map((id) => usable.find((e) => e.id === id))
      .filter((ex): ex is Exercise => Boolean(ex) && !chosen.includes(ex!) && ex!.kind !== "cardio" && (template.muscles.includes(ex!.muscle) || anyDay(ex!)))
      .sort((a, b) => (recent.includes(a.id) ? 1 : 0) - (recent.includes(b.id) ? 1 : 0))[0];
    if (signature) {
      chosen.push(signature);
      // Placed after the main lifts as a secondary exercise, so trimming for time keeps it.
      const after = items.findIndex((i) => i.role !== "main");
      const item = prescribe(signature, "secondary", style, profile.units, history, undefined, ctx);
      if (after < 0) items.push(item);
      else items.splice(after, 0, item);
    }
  }

  // Pinned exercises that no slot picked are added as accessories.
  for (const id of pinned) {
    const ex = usable.find((e) => e.id === id);
    if (ex && !chosen.includes(ex)) {
      chosen.push(ex);
      items.push(prescribe(ex, ex.kind === "cardio" ? "finisher" : ex.tier === "main" ? "secondary" : "accessory", style, profile.units, history, undefined, ctx));
    }
  }

  // Too little equipment for the template: top up with whatever is possible.
  while (items.filter((i) => i.role !== "finisher").length < MIN_EXERCISES) {
    const extra = usable
      .filter((ex) => ex.kind !== "cardio" && !chosen.includes(ex))
      .sort((a, b) => b.staple - a.staple || hash(seed + a.id) - hash(seed + b.id))[0];
    if (!extra) break;
    chosen.push(extra);
    items.push(prescribe(extra, "accessory", style, profile.units, history, undefined, ctx));
  }

  const fixed = new Set(items.filter((_, i) => slots[i]?.scheme).map((it) => it.exercise_id));
  fitToTime(items, profile.session_minutes * 60 - WARMUP_SECONDS, fixed);
  capExercises(items, profile.max_exercises);
  items.sort((a, b) => ROLE_ORDER[a.role ?? "accessory"] - ROLE_ORDER[b.role ?? "accessory"]);
  return { focus: template.name, exercises: items };
}

/**
 * Make a session fit its time. In order: drop accessories down to two, trim
 * sets (accessories, then secondary lifts, then main lifts to three), drop the
 * remaining accessories, shorten then drop the finisher, then drop secondary
 * lifts. Main lifts are never removed; in very short sessions they drop to two sets.
 */
function fitToTime(items: PlanExercise[], budget: number, fixed: Set<string>, minLifts = MIN_EXERCISES) {
  const MIN_EXERCISES = minLifts;
  const total = () => items.reduce((sum, it) => sum + itemSeconds(it), 0);
  const lifts = () => items.filter((i) => i.role !== "finisher").length;
  const count = (role: Role) => items.filter((i) => i.role === role).length;
  const dropLast = (test: (i: PlanExercise) => boolean) => {
    const idx = findLastIndex(items, test);
    if (idx < 0) return false;
    items.splice(idx, 1);
    return true;
  };

  while (total() > budget && count("accessory") > 2 && lifts() > MIN_EXERCISES) dropLast((i) => i.role === "accessory");
  for (const [role, floor] of [["accessory", 2], ["secondary", 2], ["main", 3]] as const) {
    while (total() > budget) {
      const target = items
        .filter((i) => i.role === role && i.sets > floor && !fixed.has(i.exercise_id))
        .sort((a, b) => b.sets - a.sets)[0];
      if (!target) break;
      target.sets -= 1;
    }
  }
  while (total() > budget && lifts() > MIN_EXERCISES && dropLast((i) => i.role === "accessory"));
  while (total() > budget) {
    const item = items.find((i) => i.role === "finisher");
    if (!item) break;
    if (item.minutes && item.minutes > 5) item.minutes -= 5;
    else items.splice(items.indexOf(item), 1);
  }
  while (total() > budget && lifts() > MIN_EXERCISES && dropLast((i) => i.role === "secondary" && !fixed.has(i.exercise_id)));
  // Last resort for very short sessions: heavy lifts, fixed programs included, drop to two sets.
  while (total() > budget) {
    const target = items.filter((i) => i.role !== "finisher" && i.sets > 2).sort((a, b) => b.sets - a.sets)[0];
    if (!target) break;
    target.sets -= 1;
  }
}

/**
 * Keep at most `max` lifting exercises: drop accessories from the end first, then
 * secondary lifts. Main lifts and a cardio finisher stay.
 */
function capExercises(items: PlanExercise[], max: number | undefined) {
  if (!max) return;
  const limit = Math.max(MIN_EXERCISES, Math.round(max));
  const lifts = () => items.filter((i) => i.role !== "finisher").length;
  for (const role of ["accessory", "secondary"] as const) {
    while (lifts() > limit) {
      const idx = findLastIndex(items, (i) => i.role === role);
      if (idx < 0) break;
      items.splice(idx, 1);
    }
  }
}

/**
 * Fit the rest of a workout in progress into the time left. Exercises in `keep`
 * (already started or done) are untouched and their time is counted first; the
 * others are trimmed the same way a new session is: accessories go first, then
 * sets, and main lifts stay. Returns the new list in the original order.
 */
export function trimToFit(items: PlanExercise[], secondsLeft: number, keep: ReadonlySet<string>): PlanExercise[] {
  const open = items.filter((i) => !keep.has(i.exercise_id)).map((i) => ({ ...i }));
  // Nothing left to change, or it already fits.
  const openSeconds = open.reduce((sum, it) => sum + itemSeconds(it), 0);
  if (!open.length || openSeconds <= secondsLeft) return items;
  fitToTime(open, Math.max(0, secondsLeft), new Set(), 0);
  const kept = new Map(open.map((i) => [i.exercise_id, i]));
  return items.flatMap((i) => (keep.has(i.exercise_id) ? [i] : kept.has(i.exercise_id) ? [kept.get(i.exercise_id)!] : []));
}

function findLastIndex<T>(list: T[], test: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) return i;
  return -1;
}

/** Build a whole week of a split, rotating days and avoiding repeats across the week. */
export function generateWeek(
  profile: GeneratorProfile,
  available: ReadonlySet<string>,
  splitId: string,
  ctx: GeneratorContext = {},
): WeekPlan {
  const days = Math.min(6, Math.max(1, Math.round(profile.days_per_week)));
  const recent = [...(ctx.recent ?? [])];
  const out: PlanDay[] = [];
  for (let i = 0; i < days; i++) {
    const day = generateSplitDay(profile, available, splitId, i, { ...ctx, recent });
    recent.unshift(...day.exercises.map((e) => e.exercise_id));
    out.push(day);
  }
  return { goal: profile.goal, units: profile.units, days: out };
}

/** Exercise ids in the plan that cannot be done with `available`. Empty means the plan is valid. */
export function validatePlan(plan: WeekPlan, available: ReadonlySet<string>): string[] {
  const bad: string[] = [];
  for (const day of plan.days) {
    for (const item of day.exercises) {
      const ex = EXERCISES_BY_ID[item.exercise_id];
      if (!ex || !ex.requires.every((r) => available.has(r))) bad.push(item.exercise_id);
    }
  }
  return bad;
}

/**
 * Find a replacement for one exercise in a day.
 * `available` should already exclude the equipment that is taken or missing.
 * Prefers the same pattern and muscle, then the same muscle. Returns null when nothing fits.
 */
export function findSubstitute(
  day: PlanDay,
  exerciseId: string,
  available: ReadonlySet<string>,
  profile: GeneratorProfile,
  history: Record<string, LastResult> = {},
  seed = "",
  ctx: Pick<GeneratorContext, "start"> = {},
): PlanExercise | null {
  const original = EXERCISES_BY_ID[exerciseId];
  const current = day.exercises.find((e) => e.exercise_id === exerciseId);
  if (!original || !current) return null;
  const inDay = new Set(day.exercises.map((item) => item.exercise_id));
  const pool = EXERCISES.filter(
    (ex) => !inDay.has(ex.id) && ex.muscle === original.muscle && isUsable(ex, available, profile),
  );
  const tiers = [
    pool.filter((ex) => ex.pattern === original.pattern && ex.kind === original.kind),
    pool.filter((ex) => ex.kind === original.kind),
    pool,
  ];
  const role = current.role ?? "accessory";
  const style: Style = current.reps && current.reps[1] <= 4 ? "power" : STYLE_FOR_GOAL[profile.goal];
  for (const tier of tiers) {
    if (!tier.length) continue;
    const slot: Slot = { role };
    const best = tier
      .map((ex) => ({ ex, s: scoreExercise(ex, slot, style, [], profile, [], seed) }))
      .sort((a, b) => b.s - a.s)[0].ex;
    return {
      ...prescribe(best, role, style, profile.units, history, undefined, ctx),
      sets: current.sets,
      rest_seconds: current.rest_seconds,
      reps: best.kind === "cardio" ? null : current.reps ? fitReps(current.reps, best) : null,
      swapped_from: exerciseId,
    };
  }
  return null;
}

/** Rough length of a day in minutes, including warm-up. */
export function estimateMinutes(day: PlanDay): number {
  return Math.round((WARMUP_SECONDS + day.exercises.reduce((sum, it) => sum + itemSeconds(it), 0)) / 60);
}
