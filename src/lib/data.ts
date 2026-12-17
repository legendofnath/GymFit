"use client";

/**
 * The data layer. Every screen reads and saves through these functions and the
 * selectors in store.ts; no screen touches storage directly.
 *
 * Today everything is saved in this browser (store.ts). When accounts and a
 * database are added, these functions are reimplemented against the database
 * with the same names and arguments, and the screens do not change.
 */

import type { GymInfo } from "./gyms";
import { localDate, type WorkoutLog } from "./history";
import type { WeekPlanState } from "./plan";
import type { SavedWorkout } from "./custom";
import { update, type Body, type BodyEntry, type Preferences, type Session, type State } from "./store";

// ---------- profile ----------

export function saveProfile(body: Body, prefs: Preferences) {
  update(() => ({ body, prefs }));
}

/** Change some preferences, keeping the rest. */
export function updatePrefs(patch: Partial<Preferences>) {
  update((s) => (s.prefs ? { prefs: { ...s.prefs, ...patch } } : {}));
}

export function chooseSplit(splitId: string) {
  update((s) => (s.prefs ? { prefs: { ...s.prefs, split: splitId } } : {}));
}

// ---------- gyms and equipment ----------

export function selectGym(gymId: string) {
  update(() => ({ gymId }));
}

export function addCustomGym(gym: GymInfo) {
  update((s) => ({ customGyms: [...s.customGyms, gym] }));
}

/** Mark a piece of equipment as present or missing at a gym. */
export function setEquipmentPresent(gymId: string, equipmentId: string, present: boolean) {
  update((s) => {
    const current = s.edits[gymId] ?? { added: [], removed: [] };
    const added = new Set(current.added);
    const removed = new Set(current.removed);
    if (present) {
      removed.delete(equipmentId);
      added.add(equipmentId);
    } else {
      added.delete(equipmentId);
      removed.add(equipmentId);
    }
    return { edits: { ...s.edits, [gymId]: { added: [...added], removed: [...removed] } } };
  });
}

// ---------- the workout in progress ----------

export function startSession(session: Session) {
  update(() => ({ session }));
}

export function updateSession(change: (session: Session) => Partial<Session>) {
  update((s) => (s.session ? { session: { ...s.session, ...change(s.session) } } : {}));
}

/** Throw away the workout in progress without logging it. */
export function discardSession() {
  update(() => ({ session: null }));
}

// ---------- finished workouts ----------

/** Archive a finished workout and clear the one in progress. A workout started from the week plan is marked done there. */
export function finishWorkout(log: WorkoutLog) {
  update((s) => {
    const i = s.session?.plan_index;
    const week = s.session?.plan_week;
    const mark = (p: WeekPlanState | null | undefined) =>
      p && i !== null && i !== undefined && p.days[i] && (week === undefined || week === null || p.week_start === week)
        ? { ...p, days: p.days.map((d, k) => (k === i ? { ...d, log_id: log.id } : d)) }
        : (p ?? null);
    return { log: [log, ...s.log], session: null, plan: mark(s.plan), nextPlan: mark(s.nextPlan) };
  });
}

// ---------- saved workouts ----------

export function saveTemplate(t: SavedWorkout) {
  update((s) => ({ templates: [t, ...(s.templates ?? []).filter((x) => x.id !== t.id)] }));
}

export function deleteTemplate(id: string) {
  update((s) => ({ templates: (s.templates ?? []).filter((x) => x.id !== id) }));
}

// ---------- week plan ----------

export function savePlan(plan: WeekPlanState | null) {
  update(() => ({ plan }));
}

export function saveNextPlan(nextPlan: WeekPlanState | null) {
  update(() => ({ nextPlan }));
}

/** When a new week starts, the plan made for it becomes this week's plan. */
export function rollPlans(thisWeek: number) {
  update((s) => (s.nextPlan && s.nextPlan.week_start === thisWeek ? { plan: s.nextPlan, nextPlan: null } : {}));
}

// ---------- body weight ----------

/** Log a body weight. The newest entry also becomes the profile's weight, used for calorie estimates. */
export function logBodyWeight(weightKg: number, at: number) {
  update((s) => {
    const entry: BodyEntry = { id: `b${at.toString(36)}`, at, date: localDate(at), weight_kg: weightKg };
    const bodyLog = [entry, ...s.bodyLog].sort((a, b) => b.at - a.at);
    const latest = bodyLog[0];
    return { bodyLog, body: s.body ? { ...s.body, weight_kg: latest.weight_kg } : s.body };
  });
}

export function deleteBodyWeight(id: string) {
  update((s) => {
    const bodyLog = s.bodyLog.filter((b) => b.id !== id);
    return { bodyLog, body: s.body && bodyLog[0] ? { ...s.body, weight_kg: bodyLog[0].weight_kg } : s.body };
  });
}

/** Save changes to a finished workout. The edited copy replaces the one with the same id. */
export function updateWorkout(log: WorkoutLog) {
  update((s) => ({ log: s.log.map((l) => (l.id === log.id ? log : l)) }));
}

/** Delete a workout. Returns it so the screen can offer undo. */
export function deleteWorkout(id: string): WorkoutLog | null {
  let removed: WorkoutLog | null = null;
  update((s) => {
    removed = s.log.find((l) => l.id === id) ?? null;
    return { log: s.log.filter((l) => l.id !== id) };
  });
  return removed;
}

export function restoreWorkout(log: WorkoutLog) {
  update((s) => (s.log.some((l) => l.id === log.id) ? {} : { log: [...s.log, log].sort((a, b) => b.finished_at - a.finished_at) }));
}

// ---------- backup ----------

const BACKUP_APP = "Plate Expectations";
/** Backups made before the app was renamed still import. */
const LEGACY_BACKUP_APPS: readonly string[] = ["GymFit"];
const BACKUP_VERSION = 1;

type Saved = Pick<State, "body" | "prefs" | "gymId" | "customGyms" | "edits" | "log"> & Partial<Pick<State, "bodyLog" | "plan" | "templates">>;

interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exported_at: string;
  data: Saved;
}

export function markBackedUp(at: number) {
  update(() => ({ lastBackupAt: at }));
}

/** Everything except the workout in progress, as a downloadable file. */
export function exportBackup(state: State, now: number): { filename: string; text: string } {
  const backup: Backup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exported_at: new Date(now).toISOString(),
    data: {
      body: state.body,
      prefs: state.prefs,
      gymId: state.gymId,
      customGyms: state.customGyms,
      edits: state.edits,
      log: state.log,
      bodyLog: state.bodyLog,
      plan: state.plan,
      templates: state.templates ?? [],
    },
  };
  // Local date, so an evening backup is named for today rather than tomorrow in UTC.
  const day = localDate(now);
  return { filename: `plate-expectations-backup-${day}.json`, text: JSON.stringify(backup, null, 2) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Check a backup file without changing anything. */
export function readBackup(text: string): { ok: true; data: Saved; workouts: number } | { ok: false; message: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: "That file is not a Plate Expectations backup. It could not be read." };
  }
  if (!isObject(parsed) || (parsed.app !== BACKUP_APP && !LEGACY_BACKUP_APPS.includes(String(parsed.app))) || !isObject(parsed.data)) {
    return { ok: false, message: "That file is not a Plate Expectations backup." };
  }
  if (typeof parsed.version !== "number" || parsed.version > BACKUP_VERSION) {
    return { ok: false, message: "This backup was made by a newer version of Plate Expectations. Reload the app and try again." };
  }
  const d = parsed.data;
  const log = Array.isArray(d.log) ? d.log : [];
  const validLog = log.filter(
    (l): l is WorkoutLog =>
      isObject(l) && typeof l.id === "string" && typeof l.finished_at === "number" && Array.isArray(l.exercises),
  );
  if (validLog.length !== log.length) {
    return { ok: false, message: "Some workouts in this backup are damaged, so nothing was restored." };
  }
  const data: Saved = {
    body: isObject(d.body) ? (d.body as unknown as State["body"]) : null,
    prefs: isObject(d.prefs) ? (d.prefs as unknown as State["prefs"]) : null,
    gymId: typeof d.gymId === "string" ? d.gymId : null,
    customGyms: Array.isArray(d.customGyms) ? (d.customGyms as GymInfo[]) : [],
    edits: isObject(d.edits) ? (d.edits as State["edits"]) : {},
    log: validLog,
    bodyLog: Array.isArray(d.bodyLog) ? (d.bodyLog as State["bodyLog"]) : [],
    plan: isObject(d.plan) ? (d.plan as unknown as State["plan"]) : null,
    templates: Array.isArray(d.templates) ? (d.templates as State["templates"]) : [],
  };
  return { ok: true, data, workouts: validLog.length };
}

/** Replace everything on this device with a checked backup. */
export function restoreBackup(data: Saved) {
  update(() => ({ ...data, session: null }));
}
