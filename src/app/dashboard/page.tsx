"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MuscleSetsChart } from "@/components/Charts";
import { EquipmentArt } from "@/components/EquipmentArt";
import { ExerciseSheet } from "@/components/ExerciseSheet";
import { EXERCISES_BY_ID } from "@/lib/exercises";
import {
  STYLE_FOR_GOAL,
  estimateMinutes,
  findSubstitute,
  trimToFit,
  generateSplitDay,
  type GeneratorProfile,
} from "@/lib/generator";
import {
  WEEKLY_TARGET,
  computeStats,
  estimateKcal,
  lastResults,
  localDate,
  recentExercises,
  recommendDay,
  weeklySets,
  workoutVolume,
  type WorkoutLog,
} from "@/lib/history";
import { ROLE_INFO, STYLE_INFO } from "@/lib/learn";
import { SPLITS, SPLITS_BY_ID, defaultSplit } from "@/lib/splits";
import { chooseSplit as saveSplit, finishWorkout, startSession, updateSession } from "@/lib/data";
import { currentGym, gymEquipment, useStore, type SetEntry, type Session } from "@/lib/store";
import type { Goal, PlanExercise, Role } from "@/lib/types";

const GOAL_NAME: Record<Goal, string> = {
  strength: "Strength",
  bodybuilding: "Build muscle",
  power: "Power",
  weight_loss: "Lose weight",
};

const ROLE_COLOR: Record<Role, string> = {
  main: "var(--plate-red)",
  secondary: "var(--plate-blue)",
  accessory: "var(--plate-green)",
  finisher: "var(--slate)",
};

const clock = () => Date.now();
const nowHHMM = () => {
  const d = new Date();
  const minutes = Math.ceil((d.getHours() * 60 + d.getMinutes()) / 15) * 15;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

function clockTime(hhmm: string, add: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (h * 60 + m + Math.round(add)) % (24 * 60);
  return new Date(2000, 0, 1, Math.floor(total / 60), total % 60).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** 95 -> "1:35" */
function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function itemMinutes(item: PlanExercise): number {
  return item.minutes ?? (item.sets * (45 + item.rest_seconds) + 60) / 60;
}

function blankEntries(item: PlanExercise, units: string): SetEntry[] {
  void units;
  const weight = item.target_weight === null ? "" : String(item.target_weight);
  return Array.from({ length: item.minutes ? 1 : item.sets }, () => ({
    weight,
    reps: item.minutes ? String(item.minutes) : item.reps ? String(item.reps[1]) : "",
    done: false,
  }));
}

export default function DashboardPage() {
  const state = useStore();
  const router = useRouter();
  const gym = state.hydrated ? currentGym(state) : null;
  const missingSetup = state.hydrated && (!state.body || !state.prefs || !gym);

  useEffect(() => {
    if (!missingSetup) return;
    router.replace(!state.body || !state.prefs ? "/setup" : "/gym");
  }, [missingSetup, state.body, state.prefs, router]);

  if (!state.hydrated || missingSetup || !gym || !state.prefs) return null;
  return <Dashboard key={gym.id} />;
}

function Dashboard() {
  const state = useStore();
  const gym = currentGym(state)!;
  const prefs = state.prefs!;
  const units = prefs.units;
  const saved = state.session && state.session.gymId === gym.id ? state.session : null;
  const splitId = prefs.split ?? defaultSplit(prefs.days_per_week, prefs.goal, prefs.experience);
  const split = SPLITS_BY_ID[splitId] ?? SPLITS[0];

  const [now] = useState(clock);
  const recommendation = recommendDay(split.id, state.log, now);
  const [dayIndex, setDayIndex] = useState(saved?.day.day_index ?? recommendation.dayIndex);
  const [minutes, setMinutes] = useState(saved?.minutes ?? prefs.session_minutes);
  const [goal, setGoal] = useState<Goal>(saved?.goal ?? prefs.goal);
  const [start, setStart] = useState(saved?.start ?? nowHHMM);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [finished, setFinished] = useState<WorkoutLog | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Rest timer: when it ends, which exercise it is for, and the current tick.
  const [rest, setRest] = useState<{ end: number; total: number; name: string } | null>(null);
  const [tick, setTick] = useState(clock);
  const [restOver, setRestOver] = useState(false);
  // 0 means as many exercises as fit the time.
  const [maxExercises, setMaxExercises] = useState(0);
  const workoutStarted = saved?.started_at ?? null;

  // The workout clock ticks once a second while a workout is running.
  useEffect(() => {
    if (!workoutStarted) return;
    const timer = setInterval(() => setTick(clock()), 1000);
    return () => clearInterval(timer);
  }, [workoutStarted]);

  useEffect(() => {
    if (!rest) return;
    const timer = setInterval(() => {
      const t = clock();
      setTick(t);
      if (t >= rest.end) {
        navigator.vibrate?.([200, 100, 200]);
        setRest(null);
        setRestOver(true);
        setTimeout(() => setRestOver(false), 4000);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [rest]);

  const equipment = gymEquipment(state, gym);
  const available = new Set(equipment.map((item) => item.id));
  const history = lastResults(state.log);
  const profile: GeneratorProfile = {
    ...prefs,
    goal,
    session_minutes: minutes,
    max_exercises: maxExercises || undefined,
  };
  const stats = computeStats(state.log, units, now);
  const sets = weeklySets(state.log, now);

  function chooseSplit(id: string) {
    saveSplit(id);
    setDayIndex(recommendDay(id, state.log, now).dayIndex);
  }

  function generate(force = false) {
    if (!force && doneSets > 0) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    setRest(null);
    const day = generateSplitDay(profile, available, split.id, dayIndex, {
      history,
      recent: recentExercises(state.log),
      seed: String(clock()),
    });
    const entries = Object.fromEntries(day.exercises.map((item) => [item.exercise_id, blankEntries(item, units)]));
    setNotice(null);
    setFinished(null);
    startSession({ day, gymId: gym.id, goal, minutes, start, entries, started_at: null });
  }

  const patchSession = updateSession;

  /** Set rows for an exercise; workouts saved before set logging existed get fresh rows. */
  function entriesFor(s: Session, exerciseId: string): SetEntry[] {
    const existing = s.entries?.[exerciseId];
    if (existing) return existing;
    const item = s.day.exercises.find((e) => e.exercise_id === exerciseId);
    return item ? blankEntries(item, units) : [];
  }

  function setEntry(exerciseId: string, index: number, patch: Partial<SetEntry>) {
    if (patch.done) {
      const item = saved?.day.exercises.find((e) => e.exercise_id === exerciseId);
      if (item && !item.minutes && item.rest_seconds > 0) {
        const t = clock();
        setTick(t);
        setRestOver(false);
        setRest({ end: t + item.rest_seconds * 1000, total: item.rest_seconds, name: EXERCISES_BY_ID[exerciseId].name });
      }
    }
    patchSession((s) => {
      const list = [...entriesFor(s, exerciseId)];
      list[index] = { ...list[index], ...patch };
      // Carry a changed weight down to the sets that are not done yet.
      if (patch.weight !== undefined) {
        for (let i = index + 1; i < list.length; i++) if (!list[i].done) list[i] = { ...list[i], weight: patch.weight };
      }
      return {
        entries: { ...s.entries, [exerciseId]: list },
        started_at: s.started_at ?? (patch.done ? clock() : null),
      };
    });
  }

  function addSet(exerciseId: string) {
    patchSession((s) => {
      const list = entriesFor(s, exerciseId);
      const last = list.at(-1) ?? { weight: "", reps: "", done: false };
      return { entries: { ...s.entries, [exerciseId]: [...list, { ...last, done: false }] } };
    });
  }

  function swap(exerciseId: string) {
    if (!saved) return;
    const without = new Set(available);
    for (const r of EXERCISES_BY_ID[exerciseId].requires) without.delete(r);
    const sub = findSubstitute(saved.day, exerciseId, without, profile, history, String(clock()));
    if (!sub) {
      setNotice(`Nothing else here works the same muscle without that equipment. Skip ${EXERCISES_BY_ID[exerciseId].name} today.`);
      return;
    }
    setNotice(`Swapped ${EXERCISES_BY_ID[exerciseId].name} for ${EXERCISES_BY_ID[sub.exercise_id].name}.`);
    patchSession((s) => {
      const entries = { ...s.entries };
      delete entries[exerciseId];
      entries[sub.exercise_id] = blankEntries(sub, units);
      return {
        day: { ...s.day, exercises: s.day.exercises.map((it) => (it.exercise_id === exerciseId ? sub : it)) },
        entries,
      };
    });
  }

  function startClock() {
    const t = clock();
    setTick(t);
    patchSession((s) => ({ started_at: s.started_at ?? t }));
  }

  /** Trim the exercises not yet started so the workout ends at its planned time. */
  function trimRest() {
    if (!saved || !saved.started_at) return;
    const now = clock();
    const keep = new Set(
      saved.day.exercises.filter((it) => entriesFor(saved, it.exercise_id).some((e) => e.done)).map((it) => it.exercise_id),
    );
    // Time still owed to exercises already under way.
    const owed = saved.day.exercises
      .filter((it) => keep.has(it.exercise_id))
      .reduce((sum, it) => {
        const list = entriesFor(saved, it.exercise_id);
        const left = list.filter((e) => !e.done).length / Math.max(1, list.length);
        return sum + left * itemMinutes(it) * 60;
      }, 0);
    const plannedEnd = saved.started_at + total * 60000;
    const secondsLeft = (plannedEnd - now) / 1000 - owed;
    const before = saved.day.exercises;
    const after = trimToFit(before, secondsLeft, keep);
    const dropped = before.filter((b) => !after.some((a) => a.exercise_id === b.exercise_id));
    const setsCut = after.reduce((n, a) => n + Math.max(0, (before.find((b) => b.exercise_id === a.exercise_id)?.sets ?? a.sets) - a.sets), 0);
    if (!dropped.length && !setsCut) {
      setNotice("Nothing left to trim without cutting main lifts. Keep rests short to catch up.");
      return;
    }
    patchSession((s) => {
      const entries = { ...s.entries };
      for (const d of dropped) delete entries[d.exercise_id];
      for (const a of after) {
        const list = entriesFor(s, a.exercise_id);
        if (!a.minutes && list.length > a.sets) entries[a.exercise_id] = list.slice(0, Math.max(a.sets, list.filter((e) => e.done).length));
      }
      return { day: { ...s.day, exercises: after }, entries };
    });
    const parts = [
      dropped.length ? `dropped ${dropped.map((d) => EXERCISES_BY_ID[d.exercise_id].name).join(", ")}` : "",
      setsCut ? `cut ${setsCut} ${setsCut === 1 ? "set" : "sets"}` : "",
    ].filter(Boolean);
    setNotice(`Trimmed to finish on time: ${parts.join(" and ")}.`);
  }

  function finish() {
    if (!saved) return;
    const end = clock();
    const exercises = saved.day.exercises
      .map((item) => ({
        exercise_id: item.exercise_id,
        role: item.role,
        reps: item.reps,
        minutes: item.minutes,
        sets: (saved.entries?.[item.exercise_id] ?? [])
          .filter((e) => e.done)
          .map((e) => ({ weight: e.weight.trim() === "" ? null : Number(e.weight) || null, reps: Number(e.reps) || 0 })),
      }))
      .filter((ex) => ex.sets.length > 0);
    const actual = saved.started_at ? Math.round((end - saved.started_at) / 60000) : 0;
    const duration = actual >= 10 ? actual : estimateMinutes(saved.day);
    const entry: WorkoutLog = {
      id: `w${end.toString(36)}`,
      date: localDate(end),
      started_at: end - duration * 60000,
      finished_at: end,
      gym_id: gym.id,
      gym_name: gym.name,
      split: saved.day.split,
      day_index: saved.day.day_index,
      focus: saved.day.focus,
      goal: saved.goal,
      unit: units,
      exercises,
      kcal: estimateKcal(saved.goal, state.body?.weight_kg, duration),
    };
    finishWorkout(entry);
    setFinished(entry);
    setDayIndex(recommendDay(split.id, [entry, ...state.log], end).dayIndex);
  }

  const doneSets = saved
    ? Object.values(saved.entries ?? {}).reduce((n, list) => n + list.filter((e) => e.done).length, 0)
    : 0;
  const total = saved ? estimateMinutes(saved.day) : 0;
  let elapsed = 5;
  const timeline = saved?.day.exercises.map((item) => {
    const at = elapsed;
    elapsed += itemMinutes(item);
    return at;
  });
  // Pace: where the clock says you are against where the plan says you should be.
  const pace = (() => {
    if (!saved || !saved.started_at || !timeline) return null;
    const elapsed = Math.max(0, (tick - saved.started_at) / 60000);
    const current = saved.day.exercises.findIndex((it) => !entriesFor(saved, it.exercise_id).every((e) => e.done));
    let planned = total;
    if (current >= 0) {
      const it = saved.day.exercises[current];
      const list = entriesFor(saved, it.exercise_id);
      planned = timeline[current] + (list.filter((e) => e.done).length / Math.max(1, list.length)) * itemMinutes(it);
    }
    // During the warm-up, before the first set, you can't be ahead yet.
    const warmingUp = current === 0 && !entriesFor(saved, saved.day.exercises[0].exercise_id).some((e) => e.done);
    const behind = warmingUp ? Math.max(0, elapsed - planned) : elapsed - planned;
    return {
      elapsed,
      behind,
      current,
      plannedEnd: saved.started_at + total * 60000,
      projectedEnd: tick + Math.max(0, total - planned) * 60000,
    };
  })();
  // Once the workout clock runs, the schedule follows the real start time.
  const startHHMM = saved?.started_at
    ? (() => {
        const d = new Date(saved.started_at);
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      })()
    : (saved?.start ?? "00:00");
  const at = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  const style = saved ? (SPLITS_BY_ID[saved.day.split ?? ""]?.days[saved.day.day_index ?? 0]?.style ?? STYLE_FOR_GOAL[saved.goal]) : null;
  const sheetItem = saved?.day.exercises.find((e) => e.exercise_id === sheet);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p className="muted">{gym.name}</p>
        <h1 className="display">{saved ? saved.day.focus : "Today's workout"}</h1>
      </div>

      {/* Statistics */}
      <section aria-label="Your training" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          { label: "Workouts this week", value: stats.workoutsThisWeek },
          { label: "Gym days, 30 days", value: stats.daysLast30 },
          { label: `Weight moved, 30 days (${units})`, value: stats.volumeLast30.toLocaleString() },
          { label: "Calories, 30 days", value: stats.kcalLast30 ? stats.kcalLast30.toLocaleString() : "–" },
          { label: "Week streak", value: stats.streakWeeks },
        ].map((s) => (
          <div key={s.label} className="panel p-4 last:col-span-2 sm:last:col-span-1">
            <p className="num text-3xl">{s.value}</p>
            <p className="muted small leading-tight">{s.label}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
        {/* Controls */}
        <section
          className={`panel flex flex-col gap-6 lg:sticky lg:top-4 lg:order-1 lg:self-start ${saved ? "order-2" : "order-1"}`}
          aria-label="Workout settings"
        >
          <div className="well flex flex-col gap-1">
            <p className="small font-semibold">Next up: {split.days[recommendation.dayIndex].name}</p>
            <p className="muted small">{recommendation.reason}</p>
          </div>

          <div>
            <label className="field-label" htmlFor="split">
              Training split
            </label>
            <select id="split" className="input" value={split.id} onChange={(e) => chooseSplit(e.target.value)}>
              {SPLITS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.daysPerWeek.join(" or ")} days)
                </option>
              ))}
            </select>
            <p className="muted small mt-2">
              {split.bestFor}.{" "}
              <Link href="/learn#splits" className="underline underline-offset-4">
                About splits
              </Link>
            </p>
          </div>

          <fieldset>
            <legend className="field-label">Day</legend>
            <div className="choices">
              {split.days.map((d, i) => (
                <label key={`${d.name}${i}`} className="choice">
                  <input type="radio" name="day" checked={dayIndex % split.days.length === i} onChange={() => setDayIndex(i)} />
                  <span>
                    {d.name}
                    {i === recommendation.dayIndex && <span className="sr-only"> (recommended)</span>}
                    {i === recommendation.dayIndex && <span aria-hidden className="ml-1.5 inline-block h-2 w-2 rounded-full" style={{ background: "var(--plate-yellow)" }} />}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label className="field-label" htmlFor="duration">
              Duration: <span className="num text-2xl">{minutes}</span> min
            </label>
            <input id="duration" type="range" min={20} max={120} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </div>

          <div>
            <label className="field-label" htmlFor="max-exercises">
              Exercises
            </label>
            <select
              id="max-exercises"
              className="input"
              value={maxExercises}
              onChange={(e) => setMaxExercises(Number(e.target.value))}
            >
              <option value={0}>As many as fit</option>
              {[3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  At most {n}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="field-label" htmlFor="start">
                Start at
              </label>
              <input id="start" type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="goal">
                Goal
              </label>
              <select id="goal" className="input" value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>
                {(Object.keys(GOAL_NAME) as Goal[]).map((g) => (
                  <option key={g} value={g}>
                    {GOAL_NAME[g]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {confirmDiscard ? (
            <div className="well flex flex-col gap-3" role="alert">
              <p className="small">
                You have logged {doneSets === 1 ? "1 set" : `${doneSets} sets`} in this workout. Building a new one
                discards {doneSets === 1 ? "it" : "them"}. Finish and log this workout first to keep{" "}
                {doneSets === 1 ? "it" : "them"}.
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-sm" onClick={() => setConfirmDiscard(false)}>
                  Keep this workout
                </button>
                <button
                  className="btn btn-sm"
                  style={{ borderColor: "var(--plate-red)", color: "var(--plate-red)" }}
                  onClick={() => generate(true)}
                >
                  Discard and build new
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn-go w-full" onClick={() => generate()}>
              {saved ? "Build a new workout" : "Build workout"}
            </button>
          )}

          <p className="muted small">
            Using {available.size} pieces of equipment at {gym.name}.{" "}
            <Link href="/equipment" className="underline underline-offset-4">
              Check the list
            </Link>
          </p>
        </section>

        {/* Workout */}
        <section className={`flex min-w-0 flex-col gap-4 lg:order-2 ${saved ? "order-1" : "order-2"}`} aria-live="polite">
          {finished && (
            <div className="panel flex flex-col gap-3" style={{ outline: "1.5px solid var(--plate-green)" }}>
              <h2 className="display">Workout logged</h2>
              <dl className="flex flex-wrap gap-6">
                <div>
                  <dt className="muted small">Sets</dt>
                  <dd className="num text-3xl">{finished.exercises.reduce((n, e) => n + (e.minutes ? 0 : e.sets.length), 0)}</dd>
                </div>
                <div>
                  <dt className="muted small">Weight moved ({units})</dt>
                  <dd className="num text-3xl">{workoutVolume(finished, units).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="muted small">Minutes</dt>
                  <dd className="num text-3xl">{Math.round((finished.finished_at - finished.started_at) / 60000)}</dd>
                </div>
                {finished.kcal !== null && (
                  <div>
                    <dt className="muted small">About kcal</dt>
                    <dd className="num text-3xl">{finished.kcal}</dd>
                  </div>
                )}
              </dl>
              <p className="muted small">
                Saved to your history. Next up is {split.days[recommendDay(split.id, state.log, finished.finished_at).dayIndex].name}.{" "}
                <Link href="/history" className="underline underline-offset-4">
                  View history
                </Link>
              </p>
            </div>
          )}

          {!saved && !finished && (
            <div className="panel flex min-h-64 flex-col items-start justify-center gap-3">
              <h2 className="display">Ready when you are</h2>
              <p className="lede">
                Your next day is {split.days[recommendation.dayIndex].name}. Pick how long you have, then build the
                workout. Every exercise will use equipment {gym.name} has.
              </p>
            </div>
          )}

          {saved && (
            <>
              <header className="panel flex flex-col gap-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="display">{saved.day.focus}</h2>
                    <p className="muted">
                      {SPLITS_BY_ID[saved.day.split ?? ""]?.name ?? "Workout"} · {GOAL_NAME[saved.goal]} ·{" "}
                      {clockTime(startHHMM, 0)} to {clockTime(startHHMM, total)}
                    </p>
                  </div>
                  <dl className="flex gap-6">
                    <div>
                      <dt className="small muted">Minutes</dt>
                      <dd className="num text-3xl">{total}</dd>
                    </div>
                    <div>
                      <dt className="small muted">Exercises</dt>
                      <dd className="num text-3xl">{saved.day.exercises.length}</dd>
                    </div>
                    <div>
                      <dt className="small muted">Sets done</dt>
                      <dd className="num text-3xl">{doneSets}</dd>
                    </div>
                  </dl>
                </div>
                {!saved.started_at ? (
                  <div className="well flex flex-wrap items-center justify-between gap-3">
                    <p className="small">Start the clock when you begin your warm-up to keep pace with the plan.</p>
                    <button className="btn btn-go btn-sm" onClick={startClock}>
                      Start workout
                    </button>
                  </div>
                ) : (
                  pace && (
                    <div className="well flex flex-col gap-3" aria-live="off">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <p className="muted small">Workout clock</p>
                          <p className="num text-4xl">{formatClock(Math.floor(pace.elapsed * 60))}</p>
                        </div>
                        <div className="text-right">
                          <p
                            className="font-semibold"
                            style={{ color: pace.behind > 2 ? "var(--plate-red)" : pace.behind < -2 ? "var(--plate-green)" : "var(--chalk)" }}
                          >
                            {Math.abs(pace.behind) <= 2
                              ? "On pace"
                              : pace.behind > 0
                                ? `${Math.round(pace.behind)} min behind`
                                : `${Math.round(-pace.behind)} min ahead`}
                          </p>
                          <p className="muted small">
                            Planned finish {at(pace.plannedEnd)} · at this pace {at(pace.projectedEnd)}
                          </p>
                        </div>
                      </div>
                      <div className="meter" aria-hidden>
                        <span style={{ width: `${Math.min(100, (pace.elapsed / Math.max(1, total)) * 100)}%`, "--meter-color": pace.behind > 2 ? "var(--plate-red)" : "var(--plate-yellow)" } as React.CSSProperties} />
                      </div>
                      {pace.behind > 5 && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="small">Running long. Trim the exercises you haven&apos;t started so you finish on time?</p>
                          <button className="btn btn-sm" onClick={trimRest}>
                            Trim to finish on time
                          </button>
                        </div>
                      )}
                    </div>
                  )
                )}
                {style && (
                  <p className="small muted">
                    <strong className="text-[var(--chalk)]">{STYLE_INFO[style].name}:</strong> {STYLE_INFO[style].about}
                  </p>
                )}
              </header>

              {notice && <p className="well small">{notice}</p>}

              <ol className="flex flex-col gap-2">
                <li className="well flex items-center gap-4">
                  <span className="num w-16 shrink-0 text-lg">{clockTime(startHHMM, 0)}</span>
                  <span>
                    <span className="block font-semibold">Warm-up, 5 minutes</span>
                    <span className="muted small">Easy cardio, then two light sets of your first exercise.</span>
                  </span>
                </li>
                {saved.day.exercises.map((item, i) => {
                  const ex = EXERCISES_BY_ID[item.exercise_id];
                  const kit = ex.requires.at(-1);
                  const entries = entriesFor(saved, item.exercise_id);
                  const role = item.role ?? "accessory";
                  const done = entries.length > 0 && entries.every((e) => e.done);
                  const isCurrent = pace?.current === i;
                  const moveOnBy = saved.started_at ? at(saved.started_at + (timeline![i] + itemMinutes(item)) * 60000) : null;
                  return (
                    <li key={item.exercise_id} className="panel flex flex-col gap-3 p-4" style={done ? { outline: "1.5px solid var(--plate-green)" } : undefined}>
                      <div className="flex items-start gap-3 sm:gap-4">
                        <span className="num w-16 shrink-0 pt-0.5 text-lg">{clockTime(startHHMM, timeline![i])}</span>
                        <button
                          className="well hidden h-16 w-20 shrink-0 p-1 sm:block"
                          onClick={() => setSheet(item.exercise_id)}
                          aria-label={`About ${ex.name}`}
                        >
                          {kit ? <EquipmentArt id={kit} className="h-full w-full" /> : <span className="muted small">Body weight</span>}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="small mb-0.5 flex items-center gap-1.5 font-medium">
                            <span className="tag-dot" style={{ color: ROLE_COLOR[role] }} />
                            {ROLE_INFO[role].name}
                            {item.swapped_from && <span className="muted"> · swapped in</span>}
                            {isCurrent && moveOnBy && (
                              <span style={{ color: "var(--plate-yellow)" }}> · now, move on by {moveOnBy}</span>
                            )}
                          </p>
                          <h3>
                            <button className="text-left underline decoration-[var(--edge)] underline-offset-4" onClick={() => setSheet(item.exercise_id)}>
                              {ex.name}
                            </button>
                          </h3>
                          <p className="muted small">
                            {item.minutes
                              ? `${item.minutes} minutes`
                              : `${item.sets} × ${item.reps![0] === item.reps![1] ? item.reps![0] : `${item.reps![0]}–${item.reps![1]}`} reps · rest ${item.rest_seconds >= 120 ? `${item.rest_seconds / 60} min` : `${item.rest_seconds}s`}`}
                            {item.target_weight !== null && ` · target ${item.target_weight} ${units}`}
                          </p>
                        </div>
                      </div>

                      {/* Set logging */}
                      <div className="flex flex-col gap-1.5 sm:pl-[10.5rem]">
                        {entries.map((entry, n) => (
                          <div key={n} className="flex items-center gap-2">
                            <span className="muted small w-12 shrink-0">{item.minutes ? "Time" : `Set ${n + 1}`}</span>
                            {!item.minutes && (
                              <input
                                className="input w-24 min-h-10"
                                inputMode="decimal"
                                aria-label={`Set ${n + 1} weight in ${units}`}
                                placeholder={ex.requires.length ? units : "BW"}
                                value={entry.weight}
                                onChange={(e) => setEntry(item.exercise_id, n, { weight: e.target.value })}
                              />
                            )}
                            <input
                              className="input w-20 min-h-10"
                              inputMode="numeric"
                              aria-label={item.minutes ? "Minutes" : `Set ${n + 1} reps`}
                              value={entry.reps}
                              onChange={(e) => setEntry(item.exercise_id, n, { reps: e.target.value })}
                            />
                            <span className="muted small">{item.minutes ? "min" : "reps"}</span>
                            <button
                              className="btn btn-sm ml-auto"
                              aria-pressed={entry.done}
                              style={entry.done ? { background: "var(--plate-green)", borderColor: "var(--plate-green)", color: "var(--iron)" } : undefined}
                              onClick={() => setEntry(item.exercise_id, n, { done: !entry.done })}
                            >
                              {entry.done ? "Done" : "Log"}
                            </button>
                          </div>
                        ))}
                        <div className="mt-1 flex flex-wrap gap-2">
                          {!item.minutes && (
                            <button className="btn btn-sm" onClick={() => addSet(item.exercise_id)}>
                              Add set
                            </button>
                          )}
                          <button className="btn btn-sm" onClick={() => setSheet(item.exercise_id)}>
                            How to
                          </button>
                          {/* Once a set is logged the exercise is done here; swapping would lose it. */}
                          {!entries.some((e) => e.done) && (
                            <button className="btn btn-sm" onClick={() => swap(item.exercise_id)}>
                              {ex.requires.length ? "Equipment taken, swap" : "Swap"}
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <div className="panel flex flex-wrap items-center justify-between gap-3">
                <p className="muted small">
                  {doneSets ? `${doneSets} sets logged.` : "Tick Log after each set."} Finishing saves the workout to your history.
                </p>
                <button className="btn btn-go" disabled={doneSets === 0} onClick={finish}>
                  Finish and log workout
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      <section className="panel flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display">This week by muscle</h2>
          <Link href="/learn#weekly-sets" className="small underline underline-offset-4">
            Why weekly sets matter
          </Link>
        </div>
        {state.log.length ? (
          <MuscleSetsChart sets={sets} target={WEEKLY_TARGET[prefs.goal]} />
        ) : (
          <p className="muted">Finish your first workout to see how your sets spread across muscles.</p>
        )}
      </section>

      {(rest || restOver) && (
        <div role="timer" aria-live="polite" className="fixed inset-x-0 bottom-20 z-40 mx-auto max-w-md px-5 sm:bottom-6">
          <div className="panel flex items-center gap-4 py-3 shadow-lg" style={{ outline: `1.5px solid ${restOver ? "var(--plate-green)" : "var(--edge)"}` }}>
            {rest ? (
              <>
                <div className="min-w-0 flex-1">
                  <p className="muted small truncate">Rest · {rest.name}</p>
                  <p className="num text-3xl">
                    {formatClock(Math.ceil(Math.max(0, rest.end - tick) / 1000))}
                  </p>
                  <div className="meter mt-1" aria-hidden>
                    <span style={{ width: `${Math.min(100, (Math.max(0, rest.end - tick) / 1000 / rest.total) * 100)}%` }} />
                  </div>
                </div>
                <button className="btn btn-sm" onClick={() => setRest({ ...rest, end: rest.end + 30000, total: rest.total + 30 })}>
                  +30s
                </button>
                <button className="btn btn-sm" onClick={() => setRest(null)}>
                  Skip
                </button>
              </>
            ) : (
              <p className="font-semibold">Rest over. Next set.</p>
            )}
          </div>
        </div>
      )}

      {sheet && (
        <ExerciseSheet
          exerciseId={sheet}
          item={sheetItem}
          last={history[sheet]}
          units={units}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
