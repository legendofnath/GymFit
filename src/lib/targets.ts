/**
 * Specific training targets. The broad goals (build muscle, strength, power …)
 * are hard to choose between, so members pick what they're actually after,
 * with well-known people as a reference point. Each target sets the goal the
 * generator uses, suggests a split, gives extra work to the right muscles, and
 * favours the exercises that kind of athlete is known for.
 *
 * The people named are reference points for a look or way of training, not
 * promises. Elite physiques take many years, and genetics (and sometimes
 * drugs) play a large part.
 */

import type { Goal, Muscle } from "./types";

export type TargetId =
  | "classic_bodybuilder"
  | "aesthetic"
  | "lower_body"
  | "powerlifter"
  | "strongman"
  | "athlete"
  | "calisthenics"
  | "endurance"
  | "lean"
  | "healthy";

export interface Target {
  id: TargetId;
  name: string;
  /** What it looks like or what you'll be able to do. */
  detail: string;
  /** Well-known reference points. */
  think: string;
  group: "Look" | "Perform" | "Feel";
  goal: Goal;
  focus: Muscle[];
  /** Suggested splits by days per week, first that fits wins. */
  splits: string[];
  /** Exercises this kind of athlete is known for; they get a small boost. */
  favour: string[];
}

export const TARGETS: Target[] = [
  {
    id: "classic_bodybuilder",
    name: "Classic bodybuilder",
    detail: "Full, balanced muscle everywhere. Moderate reps, plenty of sets, each muscle trained twice a week.",
    think: "Arnold Schwarzenegger, Chris Bumstead",
    group: "Look",
    goal: "bodybuilding",
    focus: [],
    splits: ["arnold", "ppl", "ulppl", "upper_lower", "full_body"],
    favour: ["incline_dumbbell_press", "barbell_row", "pull_up", "lateral_raise", "barbell_curl", "skull_crusher", "leg_press", "romanian_deadlift"],
  },
  {
    id: "aesthetic",
    name: "Lean and aesthetic",
    detail: "Broad shoulders, a V-shaped back, defined arms, staying lean. Extra shoulder and back work.",
    think: "Brad Pitt in Fight Club, Bruce Lee",
    group: "Look",
    goal: "bodybuilding",
    focus: ["shoulders", "back"],
    splits: ["ppl", "upper_lower", "full_body"],
    favour: ["pull_up", "lateral_raise", "cable_lateral_raise", "incline_dumbbell_press", "face_pull", "rear_delt_fly", "chin_up", "hanging_leg_raise"],
  },
  {
    id: "lower_body",
    name: "Glutes and legs",
    detail: "Stronger, shapelier glutes and legs, with the upper body kept balanced.",
    think: "Sprinters and figure competitors",
    group: "Look",
    goal: "bodybuilding",
    focus: ["glutes", "hamstrings"],
    splits: ["lower_focus", "upper_lower", "full_body"],
    favour: ["hip_thrust", "bulgarian_split_squat", "romanian_deadlift", "cable_kickback", "hip_abduction", "walking_lunge", "leg_curl"],
  },
  {
    id: "powerlifter",
    name: "Powerlifter",
    detail: "The heaviest squat, bench press and deadlift you can manage. Low reps, long rests.",
    think: "Stefi Cohen, Ray Williams",
    group: "Perform",
    goal: "strength",
    focus: [],
    splits: ["strength_four", "five_by_five", "upper_lower", "full_body"],
    favour: ["back_squat", "barbell_bench_press", "deadlift", "close_grip_bench_press", "front_squat", "barbell_row", "overhead_press"],
  },
  {
    id: "strongman",
    name: "Strongman strength",
    detail: "Strength you can use: carrying, pulling and pressing heavy, awkward things.",
    think: "Eddie Hall, Hafþór Björnsson",
    group: "Perform",
    goal: "strength",
    focus: ["back", "core"],
    splits: ["upper_lower", "strength_four", "full_body"],
    favour: ["farmers_carry", "trap_bar_deadlift", "sandbag_carry", "sled_push", "overhead_carry", "push_press", "trap_bar_carry", "suitcase_carry"],
  },
  {
    id: "athlete",
    name: "Athlete: fast and powerful",
    detail: "Jump higher, sprint faster, hit harder. Explosive lifts, jumps and conditioning.",
    think: "Sprinters, football and basketball players",
    group: "Perform",
    goal: "power",
    focus: ["quads", "glutes"],
    splits: ["upper_lower", "full_body"],
    favour: ["box_jump", "jump_squat", "push_press", "kettlebell_swing", "medicine_ball_slam", "trap_bar_deadlift", "sled_push", "bulgarian_split_squat"],
  },
  {
    id: "calisthenics",
    name: "Calisthenics",
    detail: "Master your own body weight: pull-ups, dips, push-ups, levers and handstands.",
    think: "Gymnasts like Simone Biles",
    group: "Perform",
    goal: "calisthenics",
    focus: [],
    splits: ["upper_lower", "full_body", "ppl"],
    favour: ["pull_up", "dip", "pike_push_up", "hanging_leg_raise", "inverted_row", "pistol_squat", "handstand_push_up", "hollow_hold"],
  },
  {
    id: "endurance",
    name: "Endurance",
    detail: "Run, ride or row further and faster, with strength work that supports it.",
    think: "Eliud Kipchoge, triathletes",
    group: "Perform",
    goal: "endurance",
    focus: ["core"],
    splits: ["conditioning", "full_body", "upper_lower"],
    favour: ["single_leg_rdl", "step_up", "bulgarian_split_squat", "plank", "rowing_intervals", "bike_intervals", "dead_bug"],
  },
  {
    id: "lean",
    name: "Lose fat, keep muscle",
    detail: "Get leaner while holding on to strength. Higher reps, short rests, cardio to finish.",
    think: "",
    group: "Feel",
    goal: "weight_loss",
    focus: [],
    splits: ["conditioning", "full_body", "upper_lower"],
    favour: [],
  },
  {
    id: "healthy",
    name: "Healthy and capable",
    detail: "Stronger, fitter and moving well for everyday life. A balanced mix with nothing extreme.",
    think: "",
    group: "Feel",
    goal: "general",
    focus: [],
    splits: ["full_body", "upper_lower", "ppl"],
    favour: [],
  },
];

/** The first suggested split that fits the number of days; null when none does. */
export function splitForTarget(target: TargetId, days: number, splits: Record<string, { daysPerWeek: number[] }>): string | null {
  return TARGETS_BY_ID[target]?.splits.find((id) => splits[id]?.daysPerWeek.includes(days)) ?? null;
}

export const TARGETS_BY_ID = Object.fromEntries(TARGETS.map((t) => [t.id, t])) as Record<TargetId, Target>;

/** A target for members who set a broad goal before targets existed. */
export function targetForGoal(goal: Goal): TargetId {
  const map: Record<Goal, TargetId> = {
    bodybuilding: "classic_bodybuilder",
    strength: "powerlifter",
    power: "athlete",
    weight_loss: "lean",
    endurance: "endurance",
    calisthenics: "calisthenics",
    general: "healthy",
  };
  return map[goal];
}
