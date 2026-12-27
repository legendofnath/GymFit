"use client";

import { useSyncExternalStore } from "react";
import { SEEDED_GYMS, resolveEquipment, type EquipmentEdits, type GymInfo } from "./gyms";
import type { WorkoutLog } from "./history";
import type { WeekPlanState } from "./plan";
import type { SavedWorkout } from "./custom";
import type { Anchors } from "./startweights";
import type { TargetId } from "./targets";
import type { AvoidTag, Feel, Goal, Muscle, PlanDay, Units, Variety } from "./types";

export interface Body {
  age: number | null;
  sex: "female" | "male" | "unspecified";
  /** centimetres */
  height_cm: number | null;
  /** kilograms */
  weight_kg: number | null;
}

export interface Preferences {
  goal: Goal;
  experience: 1 | 2 | 3;
  days_per_week: number;
  session_minutes: number;
  avoid: AvoidTag[];
  units: Units;
  /** Training split id; a default is picked from days per week and goal when unset. */
  split?: string;
  /** Play a sound when rest ends. On unless turned off. */
  rest_sound?: boolean;
  /** The specific target picked in setup (classic bodybuilder, powerlifter …). */
  target?: TargetId;
  /** Up to two muscles to give extra work. */
  focus?: Muscle[];
  /** How much workouts change week to week. Balanced when unset. */
  variety?: Variety;
  /** Exercises never to suggest. */
  excluded?: string[];
  /** Exercises kept on a split day, keyed "split:dayIndex". */
  pins?: Record<string, string[]>;
  /** Weekdays the member trains, 0 = Monday. */
  training_days?: number[];
  /** Benchmark lifts in kg (about 8 reps), for starting weights. */
  anchors_kg?: Anchors;
}

export interface State {
  /** False during server render and the first client paint. */
  hydrated: boolean;
  body: Body | null;
  prefs: Preferences | null;
  gymId: string | null;
  customGyms: GymInfo[];
  edits: Record<string, EquipmentEdits>;
  /** The most recently generated workout, so it survives moving between screens. */
  session: Session | null;
  /** Finished workouts, newest first. */
  log: WorkoutLog[];
  /** Body weight entries, newest first. */
  bodyLog: BodyEntry[];
  /** The week planned ahead, if any. */
  plan: WeekPlanState | null;
  /** Next week, planned early. */
  nextPlan?: WeekPlanState | null;
  /** When a backup file was last downloaded. */
  lastBackupAt?: number | null;
  /** Workouts the member saved to reuse. */
  templates?: SavedWorkout[];
}

export interface BodyEntry {
  id: string;
  /** When it was logged. */
  at: number;
  /** YYYY-MM-DD, local */
  date: string;
  weight_kg: number;
}

export interface SetEntry {
  weight: string;
  reps: string;
  /** Cardio only: distance in miles (lb) or kilometres (kg). */
  distance?: string;
  done: boolean;
}

export interface Session {
  day: PlanDay;
  gymId: string;
  goal: Goal;
  minutes: number;
  /** "HH:MM" */
  start: string;
  /** Sets entered so far, per exercise id. */
  entries?: Record<string, SetEntry[]>;
  /** When the workout clock started (Start workout, or the first set ticked). */
  started_at?: number | null;
  /** Last time anything was logged or timed. Used to spot a workout left open. */
  last_active_at?: number | null;
  /** The exercise timer running for a hold or a cardio piece, if any. */
  timer?: ExerciseTimer | null;
  /** Index of the week-plan day this workout came from, if any. */
  plan_index?: number | null;
  /** Monday of the planned week that day belongs to. */
  plan_week?: number | null;
  /** How each exercise felt, by exercise id. */
  feel?: Record<string, Feel>;
  /** A lighter (deload) session. */
  lighter?: boolean;
}

export interface ExerciseTimer {
  exercise_id: string;
  /** Which set row the time goes into. */
  index: number;
  started_at: number;
  /** Holds log seconds; cardio logs minutes. Both count up from zero. */
  unit: "seconds" | "minutes";
  target_seconds: number;
}

// Kept in the browser for now. Accounts and a database replace this in a later step.
// Storage keys keep their names from before the rename, so saved data is not lost.
const KEY = "fit3.state.v1";
const SERVER: State = { hydrated: false, body: null, prefs: null, gymId: null, customGyms: [], edits: {}, session: null, log: [], bodyLog: [], plan: null };

let state: State | null = null;
const listeners = new Set<() => void>();

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...SERVER, ...(JSON.parse(raw) as Partial<State>), hydrated: true };
  } catch {
    // Storage unavailable or corrupt: start fresh.
  }
  return { ...SERVER, hydrated: true };
}

function snapshot(): State {
  if (!state) state = load();
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function update(change: (current: State) => Partial<State>) {
  const next = { ...snapshot(), ...change(snapshot()) };
  state = next;
  try {
    const { hydrated: _ignored, ...saved } = next;
    void _ignored;
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Nothing else to do; the app keeps working for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function resetAll() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Ignore.
  }
  state = { ...SERVER, hydrated: true };
  listeners.forEach((listener) => listener());
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER);
}

export function allGyms(s: State): GymInfo[] {
  return [...SEEDED_GYMS, ...s.customGyms];
}

export function currentGym(s: State): GymInfo | null {
  return allGyms(s).find((g) => g.id === s.gymId) ?? null;
}

export function gymEquipment(s: State, gym: GymInfo) {
  return resolveEquipment(gym, s.edits[gym.id]);
}

/** Unit helpers: the store keeps metric, the screens show the member's units. */
export const kgToLb = (kg: number) => Math.round(kg * 2.20462);
export const lbToKg = (lb: number) => lb / 2.20462;
export const cmToFtIn = (cm: number) => {
  const inches = Math.round(cm / 2.54);
  return { ft: Math.floor(inches / 12), in: inches % 12 };
};
export const ftInToCm = (ft: number, inches: number) => (ft * 12 + inches) * 2.54;
