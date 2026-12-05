/** What each goal means for the workouts it builds. */

import type { Style } from "./splits";
import type { Goal } from "./types";

export interface GoalInfo {
  name: string;
  /** One line for the goal picker. */
  detail: string;
  style: Style;
  /** Every day ends with cardio. */
  cardioEveryDay?: boolean;
  /** Prefer exercises done with body weight, bars, rings and bands. */
  bodyweightFirst?: boolean;
}

export const GOALS: Record<Goal, GoalInfo> = {
  general: { name: "General fitness", detail: "Stronger, fitter, healthier. Balanced lifting with moderate reps.", style: "hypertrophy" },
  bodybuilding: { name: "Build muscle", detail: "Size and shape. 8 to 15 reps, more sets per muscle.", style: "hypertrophy" },
  strength: { name: "Strength", detail: "Lift heavier. 4 to 6 reps on the big lifts, longer rest.", style: "strength" },
  power: { name: "Power", detail: "Your heaviest lifts. 2 to 5 reps, full rest.", style: "power" },
  weight_loss: { name: "Lose weight", detail: "Higher reps, short rest, cardio to finish.", style: "conditioning", cardioEveryDay: true },
  endurance: { name: "Endurance and cardio", detail: "Fitness for running, cycling or sport. Light circuits and more cardio.", style: "conditioning", cardioEveryDay: true },
  calisthenics: { name: "Calisthenics", detail: "Body-weight strength: pull-ups, dips, push-ups, rings and bars.", style: "hypertrophy", bodyweightFirst: true },
};

export const GOAL_ORDER: Goal[] = ["general", "bodybuilding", "strength", "power", "weight_loss", "endurance", "calisthenics"];

/** Equipment that counts as calisthenics kit. */
export const CALISTHENICS_KIT = new Set([
  "pull_up_bar", "dip_station", "gymnastic_rings", "parallettes", "resistance_bands", "flat_bench", "plyo_box",
  "mat", "ab_wheel", "suspension_trainer", "captains_chair", "jump_rope", "stability_ball",
]);
