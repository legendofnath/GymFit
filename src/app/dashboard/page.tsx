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
import { chooseSplit as saveSplit, discardSession, finishWorkout, rollPlans, saveTemplate, startSession, updatePrefs, updateSession } from "@/lib/data";
import { heaviestLogged, newRecords, recordToBeat, repsToBeat } from "@/lib/progress";
import { countOptions, distanceOptions, distanceUnit, pace, weightKind, weightOptions } from "@/lib/weights";
import { blankEntries, blankSession, isHold } from "@/lib/entries";
import { describePlates, platesFor } from "@/lib/plates";
import { weekStart } from "@/lib/week";
import { resolveAnchors, startingWeight } from "@/lib/startweights";
import { itemFor, moveItem, toSaved } from "@/lib/custom";
import { ExercisePicker } from "@/components/ExercisePicker";
import { GENERAL_WARMUP, routineFor } from "@/lib/warmups";
import { WarmupList } from "@/components/WarmupList";
import { InstallCard } from "@/components/DeviceSetup";
import { GOALS, GOAL_ORDER } from "@/lib/goals";
import { keepScreenOn, letScreenSleep, playRestOver, unlockSound } from "@/lib/alerts";
import { MUSCLE_NAME } from "@/components/ExerciseSheet";
import { elapsedSeconds, finishTimeFrom, isLeftOpen, lastActive, timerEnd } from "@/lib/session";
import { currentGym, gymEquipment, useStore, type SetEntry, type Session } from "@/lib/store";
import type { Feel, Goal, Muscle, PlanExercise, Role } from "@/lib/types";

/** The main muscles of a list of exercises, in order, without cardio. */
function musclesOf(ids: string[]): Muscle[] {
  const out: Muscle[] = [];
  for (const id of ids) {
    const m = EXERCISES_BY_ID[id]?.muscle;
    if (m && m !== "cardio" && !out.includes(m)) out.push(m);
  }
  return out;
}

const GOAL_NAME = Object.fromEntries(Object.entries(GOALS).map(([g, i]) => [g, i.name])) as Record<Goal, string>;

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

/** 95 -> "1:35", 3725 -> "1:02:05" */
function formatClock(seconds: number): string {
  const ss = String(seconds % 60).padStart(2, "0");
  if (seconds < 3600) return `${Math.floor(seconds / 60)}:${ss}`;
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${ss}`;
}

function itemMinutes(item: PlanExercise): number {
  return item.minutes ?? (item.sets * (45 + item.rest_seconds) + 60) / 60;
}

const hhmmOf = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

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
  const [startAt, setStartAt] = useState(saved?.start ?? nowHHMM);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [platesFor_, setPlatesFor] = useState<string | null>(null);
  const [finished, setFinished] = useState<WorkoutLog | null>(null);
  const [records, setRecords] = useState<string[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState<false | "generate" | "own" | number>(false);
  // Rest timer: when it ends, which exercise it is for, and the current tick.
  const [rest, setRest] = useState<{ end: number; total: number; name: string } | null>(null);
  const [tick, setTick] = useState(clock);
  const [restOver, setRestOver] = useState(false);
  // 0 means as many exercises as fit the time.
  const [maxExercises, setMaxExercises] = useState(0);
  const [lighter, setLighter] = useState(false);
  // On phones, statistics and workout settings start collapsed so the next workout comes first.
  const [statsOpen, setStatsOpen] = useState(false);
  const [musclesOpen, setMusclesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const [saveName, setSaveName] = useState<string | null>(null);
  const workoutStarted = saved?.started_at ?? null;

  const [finishAt, setFinishAt] = useState("");
  const [finishError, setFinishError] = useState<string | null>(null);

  // The workout clock and any exercise timer tick while a workout is running.
  useEffect(() => {
    if (!workoutStarted) return;
    const timer = setInterval(() => setTick(clock()), 500);
    return () => clearInterval(timer);
  }, [workoutStarted]);

  // Keep the screen on while a workout is running, so the phone doesn't lock and pause the timers.
  useEffect(() => {
    if (!workoutStarted) return;
    void keepScreenOn();
    const again = () => {
      if (document.visibilityState === "visible") void keepScreenOn();
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      void letScreenSleep();
    };
  }, [workoutStarted]);

  // An exercise timer left running stops and logs itself.
  const runningTimerEnd = saved ? timerEnd(saved) : null;
  useEffect(() => {
    if (runningTimerEnd !== null && tick >= runningTimerEnd) stopTimer(runningTimerEnd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, runningTimerEnd]);

  useEffect(() => {
    if (!rest) return;
    const timer = setInterval(() => {
      const t = clock();
      setTick(t);
      if (t >= rest.end) {
        if (prefs.rest_sound !== false) playRestOver();
        else navigator.vibrate?.([200, 100, 200]);
        setRest(null);
        setRestOver(true);
        setTimeout(() => setRestOver(false), 4000);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [rest, prefs.rest_sound]);

  const equipment = gymEquipment(state, gym);
  const available = new Set(equipment.map((item) => item.id));
  const history = lastResults(state.log);
  const profile: GeneratorProfile = {
    ...prefs,
    goal,
    session_minutes: minutes,
    max_exercises: maxExercises || undefined,
  };
  const anchors = resolveAnchors(prefs.anchors_kg, state.body, prefs.experience);
  const start = (id: string) => startingWeight(id, anchors, units);
  const stats = computeStats(state.log, units, now);
  // Suggest a lighter week after six straight training weeks with no lighter session.
  const lighterDue = stats.streakWeeks >= 6 && !state.log.some((l) => l.lighter && now - l.finished_at < 6 * 7 * 86400000);
  // A plan made last week for this week becomes this week's plan.
  useEffect(() => rollPlans(weekStart(now)), [now]);
  // Today's day in this week's plan, if the plan is for this week.
  const plan = state.plan && state.plan.week_start === weekStart(now) ? state.plan : null;
  const todayWeekday = (new Date(now).getDay() + 6) % 7;
  const todayIndex = plan ? plan.days.findIndex((d) => d.weekday === todayWeekday) : -1;
  const todayPlanned = todayIndex >= 0 ? plan!.days[todayIndex] : null;
  const sets = weeklySets(state.log, now);
  const chosenDay = split.days[dayIndex % split.days.length];
  const settingsSummary = [split.name, chosenDay.name, `${minutes} min`, GOAL_NAME[goal], lighter ? "lighter" : null]
    .filter(Boolean)
    .join(" · ");

  function openSettings() {
    setSettingsOpen(true);
    requestAnimationFrame(() => document.getElementById("workout-settings")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function chooseSplit(id: string) {
    saveSplit(id);
    setDayIndex(recommendDay(id, state.log, now).dayIndex);
  }

  function generate(force = false) {
    if (!force && doneSets > 0) {
      setConfirmDiscard("generate");
      return;
    }
    setConfirmDiscard(false);
    setRest(null);
    const day = generateSplitDay(profile, available, split.id, dayIndex, {
      history,
      recent: recentExercises(state.log),
      seed: String(clock()),
      start,
      lighter,
    });
    const entries = Object.fromEntries(day.exercises.map((item) => [item.exercise_id, blankEntries(item)]));
    setNotice(null);
    setFinished(null);
    startSession({ day, gymId: gym.id, goal, minutes, start: startAt, entries, started_at: null, lighter });
  }

  const patchSession = updateSession;

  /** Set rows for an exercise; workouts saved before set logging existed get fresh rows. */
  function entriesFor(s: Session, exerciseId: string): SetEntry[] {
    const existing = s.entries?.[exerciseId];
    if (existing) return existing;
    const item = s.day.exercises.find((e) => e.exercise_id === exerciseId);
    return item ? blankEntries(item) : [];
  }

  function setEntry(exerciseId: string, index: number, patch: Partial<SetEntry>, when = clock()) {
    if (patch.done) unlockSound();
    if (patch.done && saved) {
      const weight = Number(entriesFor(saved, exerciseId)[index]?.weight) || 0;
      const best = heaviestLogged(state.log, exerciseId, units);
      if (best > 0 && weight > best) {
        setNotice(`New record: ${weight} ${units} on ${EXERCISES_BY_ID[exerciseId].name}, the heaviest you've logged (was ${best}).`);
      }
    }
    if (patch.done) {
      const item = saved?.day.exercises.find((e) => e.exercise_id === exerciseId);
      if (item && !item.minutes && !item.superset_next && item.rest_seconds > 0 && clock() - when < item.rest_seconds * 1000) {
        const t = when;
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
        started_at: s.started_at ?? (patch.done ? when : null),
        last_active_at: patch.done ? when : s.last_active_at,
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
    const sub = findSubstitute(saved.day, exerciseId, without, profile, history, String(clock()), { start });
    if (!sub) {
      setNotice(`Nothing else here works the same muscle without that equipment. Skip ${EXERCISES_BY_ID[exerciseId].name} today.`);
      return;
    }
    setNotice(`Swapped ${EXERCISES_BY_ID[exerciseId].name} for ${EXERCISES_BY_ID[sub.exercise_id].name}.`);
    patchSession((s) => {
      const entries = { ...s.entries };
      delete entries[exerciseId];
      entries[sub.exercise_id] = blankEntries(sub);
      return {
        day: { ...s.day, exercises: s.day.exercises.map((it) => (it.exercise_id === exerciseId ? { ...sub, superset_next: it.superset_next } : it)) },
        entries,
      };
    });
  }

  /** Start an empty workout and pick its exercises. */
  function buildOwn(force = false) {
    if (!force && doneSets > 0) {
      setConfirmDiscard("own");
      return;
    }
    setConfirmDiscard(false);
    setRest(null);
    setNotice(null);
    setFinished(null);
    startSession({ day: { focus: "My workout", exercises: [] }, gymId: gym.id, goal, minutes, start: startAt, entries: {}, started_at: null });
    setPicker(true);
  }

  function addExercise(exerciseId: string) {
    const item = itemFor(exerciseId, goal, units, history, start);
    patchSession((s) => ({
      day: { ...s.day, exercises: [...s.day.exercises, item] },
      entries: { ...s.entries, [exerciseId]: blankEntries(item) },
    }));
    setPicker(false);
    setNotice(`Added ${EXERCISES_BY_ID[exerciseId].name}.`);
  }

  function removeExercise(exerciseId: string) {
    patchSession((s) => {
      const entries = { ...s.entries };
      delete entries[exerciseId];
      const list = s.day.exercises;
      const i = list.findIndex((e) => e.exercise_id === exerciseId);
      // The exercise before it can't stay paired with something that's gone.
      const exercises = list
        .map((e, k) => (k === i - 1 && e.superset_next && k + 1 === list.length - 1 ? { ...e, superset_next: false } : e))
        .filter((e) => e.exercise_id !== exerciseId);
      return { day: { ...s.day, exercises }, entries };
    });
    setMoreFor(null);
  }

  function moveExercise(index: number, by: -1 | 1) {
    patchSession((s) => ({ day: { ...s.day, exercises: moveItem(s.day.exercises, index, by) } }));
  }

  function setFeel(exerciseId: string, feel: Feel) {
    patchSession((s) => ({ feel: { ...s.feel, [exerciseId]: feel } }));
  }

  /** The key pins are stored under for this workout's split day, if it came from a split. */
  const pinKey = saved?.day.split !== undefined && saved.day.day_index !== undefined ? `${saved.day.split}:${saved.day.day_index}` : null;
  const pinnedHere = new Set(pinKey ? (prefs.pins?.[pinKey] ?? []) : []);

  /** Keep an exercise on this split day every week, or stop keeping it. */
  function togglePin(exerciseId: string) {
    if (!pinKey) return;
    const list = prefs.pins?.[pinKey] ?? [];
    const next = list.includes(exerciseId) ? list.filter((id) => id !== exerciseId) : [...list, exerciseId];
    updatePrefs({ pins: { ...prefs.pins, [pinKey]: next } });
    setNotice(
      list.includes(exerciseId)
        ? `${EXERCISES_BY_ID[exerciseId].name} is no longer kept on ${saved?.day.focus} days.`
        : `${EXERCISES_BY_ID[exerciseId].name} will stay on every ${saved?.day.focus} day.`,
    );
  }

  /** Pair an exercise with the next one as a superset, or split the pair. */
  function toggleSuperset(index: number) {
    patchSession((s) => ({
      day: { ...s.day, exercises: s.day.exercises.map((it, i) => (i === index ? { ...it, superset_next: !it.superset_next } : it)) },
    }));
  }

  /** Load today's planned day from the week plan. */
  function startPlanned(index: number, force = false) {
    const planned = state.plan?.days[index];
    if (!planned) return;
    if (!force && doneSets > 0) {
      setConfirmDiscard(index);
      return;
    }
    setConfirmDiscard(false);
    setRest(null);
    setNotice(null);
    setFinished(null);
    startSession({ day: planned.day, gymId: gym.id, goal, minutes, start: startAt, entries: blankSession(planned.day.exercises), started_at: null, plan_index: index, plan_week: plan?.week_start ?? null });
  }

  function startClock() {
    const t = clock();
    setTick(t);
    unlockSound();
    patchSession((s) => ({ started_at: s.started_at ?? t, last_active_at: t }));
  }

  /** Start the elapsed timer on a hold or a cardio piece. */
  function startTimer(item: PlanExercise, index: number) {
    if (!saved) return;
    const t = clock();
    const entry = entriesFor(saved, item.exercise_id)[index];
    const target = item.minutes
      ? item.minutes * 60
      : Number(entry?.reps) || (item.reps ? item.reps[1] * 5 : 30);
    setTick(t);
    setRest(null);
    patchSession((s) => ({
      started_at: s.started_at ?? t,
      last_active_at: t,
      timer: { exercise_id: item.exercise_id, index, started_at: t, unit: item.minutes ? "minutes" : "seconds", target_seconds: target },
    }));
  }

  /** Stop the running timer and log the time it ran. */
  function stopTimer(at = clock()) {
    const t = saved?.timer;
    if (!t) return;
    const seconds = Math.max(1, Math.round((at - t.started_at) / 1000));
    const value = t.unit === "minutes" ? String(Math.max(1, Math.round(seconds / 60))) : String(seconds);
    patchSession(() => ({ timer: null }));
    setEntry(t.exercise_id, t.index, { reps: value, done: true }, at);
  }

  function cancelTimer() {
    patchSession(() => ({ timer: null }));
  }

  /** The member came back to a workout left open and is still training. */
  function stillTraining() {
    const t = clock();
    setTick(t);
    patchSession(() => ({ last_active_at: t }));
  }

  function finishAtTyped() {
    if (!saved?.started_at) return;
    const t = finishTimeFrom(finishAt || hhmmOf(lastActive(saved)!), saved.started_at, clock());
    if (t === null) {
      setFinishError("Pick a time after the workout started and not later than now.");
      return;
    }
    setFinishError(null);
    finish(t);
  }

  function finish(end = clock()) {
    if (!saved) return;
    const exercises = saved.day.exercises
      .map((item) => ({
        exercise_id: item.exercise_id,
        role: item.role,
        reps: item.reps,
        minutes: item.minutes ? Number(saved.entries?.[item.exercise_id]?.[0]?.reps) || item.minutes : null,
        distance: item.minutes ? Number(saved.entries?.[item.exercise_id]?.[0]?.distance) || null : null,
        ...(saved.feel?.[item.exercise_id] ? { feel: saved.feel[item.exercise_id] } : {}),
        sets: (saved.entries?.[item.exercise_id] ?? [])
          .filter((e) => e.done)
          .map((e) => ({
            weight: e.weight.trim() === "" ? null : Number(e.weight) || null,
            // Holds are entered in seconds and saved as 5-second reps, so progression still works.
            reps: isHold(item.exercise_id) && !item.minutes ? Math.max(1, Math.round((Number(e.reps) || 0) / 5)) : Number(e.reps) || 0,
          })),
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
      ...(saved.lighter ? { lighter: true } : {}),
    };
    setRecords(newRecords(state.log, entry, units));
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
  const leftOpen = saved ? isLeftOpen(saved, tick) : false;
  const lastAt = saved ? lastActive(saved) : null;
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

      {/* Phones: the next workout comes first, with one tap to build or start it. */}
      {!saved && !finished && (
        <section
          className="panel flex flex-col gap-3 lg:hidden"
          aria-label="Next workout"
          style={{ outline: "1.5px solid var(--accent)" }}
        >
          {todayPlanned ? (
            <>
              <p className="muted small">Today&apos;s plan</p>
              <h2 className="display">{todayPlanned.day.focus}</h2>
              {todayPlanned.log_id ? (
                <p className="muted small">Done and logged. Nice work.</p>
              ) : (
                <p className="muted small">
                  {todayPlanned.day.exercises.length === 1 ? "1 exercise" : `${todayPlanned.day.exercises.length} exercises`} · about {estimateMinutes(todayPlanned.day)} min
                </p>
              )}
            </>
          ) : (
            <>
              <p className="muted small">{dayIndex % split.days.length === recommendation.dayIndex ? "Next up" : "Your pick"}</p>
              <h2 className="display">{chosenDay.name}</h2>
              {dayIndex % split.days.length === recommendation.dayIndex && recommendation.reason && (
                <p className="small">{recommendation.reason}</p>
              )}
              <p className="muted small">
                {minutes} min · {GOAL_NAME[goal]}
                {lighter ? " · lighter session" : ""}
              </p>
            </>
          )}
          {todayPlanned && !todayPlanned.log_id ? (
            <button className="btn btn-go w-full" onClick={() => startPlanned(todayIndex)}>
              Start today&apos;s workout
            </button>
          ) : (
            <button className="btn btn-go w-full" onClick={() => generate()}>
              Build workout
            </button>
          )}
          <div className="grid grid-cols-3 gap-2">
            <button className="btn btn-sm" onClick={openSettings}>
              Settings
            </button>
            <button className="btn btn-sm" onClick={() => buildOwn()}>
              Build my own
            </button>
            <Link href="/week" className="btn btn-sm">
              Week plan
            </Link>
          </div>
          {lighterDue && !lighter && (
            <p className="muted small">
              You&apos;ve trained {stats.streakWeeks} weeks in a row. A lighter session is under Settings.
            </p>
          )}
        </section>
      )}

      <InstallCard />

      {/* Statistics */}
      <button
        type="button"
        className="panel flex items-center justify-between gap-3 px-4 py-3 text-left lg:hidden"
        aria-expanded={statsOpen}
        aria-controls="training-stats"
        onClick={() => setStatsOpen((o) => !o)}
      >
        <span className="flex flex-col">
          <span className="small font-semibold">Your training</span>
          <span className="muted small">
            {stats.workoutsThisWeek === 1 ? "1 workout" : `${stats.workoutsThisWeek} workouts`} this week ·{" "}
            {stats.streakWeeks === 1 ? "1-week streak" : `${stats.streakWeeks}-week streak`}
          </span>
        </span>
        <span className="small underline underline-offset-4">{statsOpen ? "Hide" : "Show"}</span>
      </button>
      <section
        id="training-stats"
        aria-label="Your training"
        className={`${statsOpen ? "grid" : "hidden"} grid-cols-2 gap-2 sm:grid-cols-5 lg:grid`}
      >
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
          {todayPlanned ? (
            <div className="well hidden flex-col gap-2 lg:flex" style={{ outline: "1.5px solid var(--accent)" }}>
              <p className="small font-semibold">Today&apos;s plan: {todayPlanned.day.focus}</p>
              {todayPlanned.log_id ? (
                <p className="muted small">Done and logged.</p>
              ) : saved?.plan_index === todayIndex ? (
                <p className="muted small">In progress.</p>
              ) : (
                <button className="btn btn-go btn-sm self-start" onClick={() => startPlanned(todayIndex)}>
                  Start today&apos;s workout
                </button>
              )}
              <Link href="/week" className="small underline underline-offset-4">
                See the week plan
              </Link>
            </div>
          ) : (
            <div className="well hidden flex-col gap-1 lg:flex">
              <p className="small font-semibold">Next up: {split.days[recommendation.dayIndex].name}</p>
              <p className="muted small">{recommendation.reason}</p>
              <Link href="/week" className="small underline underline-offset-4">
                {plan ? "See the week plan" : "Plan your whole week"}
              </Link>
            </div>
          )}

          <button
            type="button"
            className="flex items-center justify-between gap-3 text-left lg:hidden"
            aria-expanded={settingsOpen}
            aria-controls="workout-settings"
            onClick={() => setSettingsOpen((o) => !o)}
          >
            <span className="flex min-w-0 flex-col">
              <span className="small font-semibold">Workout settings</span>
              <span className="muted small">{settingsSummary}</span>
            </span>
            <span className="small shrink-0 underline underline-offset-4">{settingsOpen ? "Hide" : "Change"}</span>
          </button>

          <div id="workout-settings" className={`${settingsOpen ? "flex" : "hidden"} scroll-mt-4 flex-col gap-6 lg:flex`}>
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
                    {i === recommendation.dayIndex && <span aria-hidden className="ml-1.5 inline-block h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />}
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

          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-2 small">
              <input
                type="checkbox"
                className="h-5 w-5"
                style={{ accentColor: "var(--accent)" }}
                checked={lighter}
                onChange={(e) => setLighter(e.target.checked)}
              />
              Lighter session (fewer sets, about 10% less weight)
            </label>
            {lighterDue && !lighter && (
              <p className="muted small">
                You&apos;ve trained {stats.streakWeeks} weeks in a row. A lighter week now helps you recover and keep progressing.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="field-label" htmlFor="start">
                Start at
              </label>
              <input id="start" type="time" className="input" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="goal">
                Goal
              </label>
              <select id="goal" className="input" value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>
                {GOAL_ORDER.map((g) => (
                  <option key={g} value={g}>
                    {GOAL_NAME[g]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          </div>

          {confirmDiscard !== false ? (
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
                  onClick={() =>
                    confirmDiscard === "own" ? buildOwn(true) : typeof confirmDiscard === "number" ? startPlanned(confirmDiscard, true) : generate(true)
                  }
                >
                  Discard and start new
                </button>
              </div>
            </div>
          ) : (
            <div className={`${!saved && !settingsOpen ? "hidden lg:flex" : "flex"} flex-col gap-2`}>
              <button className="btn btn-go w-full" onClick={() => generate()}>
                {saved ? "Build a new workout" : "Build workout"}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-sm" onClick={() => buildOwn()}>
                  Build my own
                </button>
                <Link href="/workouts" className="btn btn-sm">
                  My workouts
                </Link>
              </div>
            </div>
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
              {records.length > 0 && (
                <div className="well flex flex-col gap-1" style={{ outline: "1.5px solid var(--accent)" }}>
                  <p className="font-semibold">
                    {records.length === 1 ? "New personal record" : `${records.length} new personal records`}
                  </p>
                  <ul className="small flex flex-col gap-0.5">
                    {records.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
              <details>
                <summary className="cursor-pointer small font-semibold underline underline-offset-4">
                  Cool-down stretches for what you trained
                </summary>
                <div className="mt-3">
                  <WarmupList items={routineFor(musclesOf(finished.exercises.map((e) => e.exercise_id)), "stretch", available, 5)} available={available} flat />
                </div>
              </details>
              <p className="muted small">
                Saved to your history. Next up is {split.days[recommendDay(split.id, state.log, finished.finished_at).dayIndex].name}.{" "}
                <Link href="/history" className="underline underline-offset-4">
                  View history
                </Link>
              </p>
            </div>
          )}

          {!saved && !finished && (
            <div className="panel hidden min-h-64 flex-col items-start justify-center gap-3 lg:flex">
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
                    <p className="small">Start the clock when you begin your warm-up.</p>
                    <button className="btn btn-go btn-sm" onClick={startClock}>
                      Start workout
                    </button>
                  </div>
                ) : leftOpen && lastAt ? (
                  <div className="well flex flex-col gap-3" role="alert" style={{ outline: "1.5px solid var(--accent)" }}>
                    <div>
                      <p className="font-semibold">Did you forget to finish?</p>
                      <p className="small muted">
                        Nothing has been logged since {at(lastAt)}, so the clock stopped at{" "}
                        <span className="num">{formatClock(elapsedSeconds(saved, tick))}</span>.
                      </p>
                    </div>
                    {doneSets > 0 ? (
                      <>
                        <div className="flex flex-wrap gap-2">
                          <button className="btn btn-go btn-sm" onClick={() => finish(lastAt)}>
                            Finish at {at(lastAt)}
                          </button>
                          <button className="btn btn-sm" onClick={stillTraining}>
                            I&apos;m still training
                          </button>
                        </div>
                        <div className="flex flex-wrap items-end gap-2">
                          <div>
                            <label className="field-label" htmlFor="finish-at">
                              Or enter when you finished
                            </label>
                            <input
                              id="finish-at"
                              type="time"
                              className="input"
                              value={finishAt || hhmmOf(lastAt)}
                              onChange={(e) => setFinishAt(e.target.value)}
                            />
                          </div>
                          <button className="btn btn-sm" onClick={finishAtTyped}>
                            Finish at this time
                          </button>
                        </div>
                        {finishError && <p className="small" style={{ color: "var(--plate-red)" }}>{finishError}</p>}
                      </>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button className="btn btn-sm" style={{ borderColor: "var(--plate-red)", color: "var(--plate-red)" }} onClick={discardSession}>
                          Nothing logged, discard it
                        </button>
                        <button className="btn btn-sm" onClick={stillTraining}>
                          I&apos;m still training
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="well flex flex-wrap items-end justify-between gap-4" aria-live="off">
                    <div>
                      <p className="muted small">Elapsed</p>
                      <p className="num text-4xl">{formatClock(elapsedSeconds(saved, tick))}</p>
                    </div>
                    <p className="muted small">Started {at(saved.started_at)}</p>
                  </div>
                )}
                {style && (
                  <p className="small muted">
                    <strong className="text-[var(--chalk)]">{STYLE_INFO[style].name}:</strong> {STYLE_INFO[style].about}
                  </p>
                )}
              </header>

              {notice && <p className="well small">{notice}</p>}

              <ol className="flex flex-col gap-2">
                <li className="well flex flex-col gap-3">
                  <div className="flex items-center gap-4">
                    <span className="num w-16 shrink-0 text-lg">{clockTime(startHHMM, 0)}</span>
                    <span>
                      <span className="block font-semibold">Warm-up, 5 minutes</span>
                      <span className="muted small">Easy cardio, a few moves for today&apos;s muscles, then two light sets of your first exercise.</span>
                    </span>
                  </div>
                  <details className="sm:pl-20">
                    <summary className="cursor-pointer small font-semibold underline underline-offset-4">
                      Show warm-up for {musclesOf(saved.day.exercises.map((e) => e.exercise_id)).slice(0, 4).map((m) => MUSCLE_NAME[m].toLowerCase()).join(", ")}
                    </summary>
                    <div className="mt-3">
                      <WarmupList
                        items={[GENERAL_WARMUP[0], ...routineFor(musclesOf(saved.day.exercises.map((e) => e.exercise_id)).slice(0, 4), "warm-up", available, 4)]}
                        available={available}
                        flat
                      />
                    </div>
                  </details>
                </li>
                {saved.day.exercises.map((item, i) => {
                  const ex = EXERCISES_BY_ID[item.exercise_id];
                  const kit = ex.requires.at(-1);
                  const entries = entriesFor(saved, item.exercise_id);
                  const role = item.role ?? "accessory";
                  const done = entries.length > 0 && entries.every((e) => e.done);
                  const hold = Boolean(ex.hold) && !item.minutes;
                  const timed = hold || Boolean(item.minutes);
                  const timer = saved.timer;
                  const pr = recordToBeat(state.log, item.exercise_id, units);
                  const nextSet = entries.find((e) => !e.done);
                  const workingWeight = Number(nextSet?.weight) || item.target_weight || 0;
                  const toBeat = pr?.kind === "weighted" ? repsToBeat(pr.bestE1rm, workingWeight) : null;
                  const prev = i > 0 ? saved.day.exercises[i - 1] : null;
                  const partner = item.superset_next ? saved.day.exercises[i + 1] : null;
                  const inSuperset = Boolean(item.superset_next || prev?.superset_next);
                  const isLast = i === saved.day.exercises.length - 1;
                  const barbell = weightKind(item.exercise_id) === "barbell" && !item.minutes;
                  const load = barbell && workingWeight > 0 ? platesFor(workingWeight, units) : null;
                  return (
                    <li
                      key={item.exercise_id}
                      className={`panel flex flex-col gap-3 p-4 ${prev?.superset_next ? "-mt-1" : ""}`}
                      style={{
                        ...(done ? { outline: "1.5px solid var(--plate-green)" } : {}),
                        ...(inSuperset ? { borderLeft: "4px solid var(--plate-blue)" } : {}),
                      }}
                    >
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
                            {inSuperset && <span style={{ color: "var(--plate-blue)" }}> · superset</span>}
                          </p>
                          <h3>
                            <button className="text-left underline decoration-[var(--edge)] underline-offset-4" onClick={() => setSheet(item.exercise_id)}>
                              {ex.name}
                            </button>
                          </h3>
                          <p className="muted small">
                            {item.minutes
                              ? `${item.minutes} minutes`
                              : hold
                                ? `${item.sets} × ${item.reps![0] * 5}–${item.reps![1] * 5} sec hold · rest ${item.rest_seconds}s`
                                : `${item.sets} × ${item.reps![0] === item.reps![1] ? item.reps![0] : `${item.reps![0]}–${item.reps![1]}`} reps · rest ${item.rest_seconds >= 120 ? `${item.rest_seconds / 60} min` : `${item.rest_seconds}s`}`}
                            {item.target_weight !== null && ` · target ${item.target_weight} ${units}`}
                          </p>
                          {partner && (
                            <p className="small mt-0.5" style={{ color: "var(--plate-blue)" }}>
                              One set of this, then one of {EXERCISES_BY_ID[partner.exercise_id].name}, then rest.
                            </p>
                          )}
                          {pr && pr.records[0] && (
                            <p className="small mt-0.5">
                              <span style={{ color: "var(--accent)" }}>Record</span> {pr.records[0].value}
                              {pr.kind === "weighted" && workingWeight > 0 && (
                                <span className="muted">
                                  {workingWeight > pr.heaviest
                                    ? ` · ${workingWeight} ${units} would be your heaviest`
                                    : toBeat
                                      ? ` · ${toBeat} reps at ${workingWeight} ${units} beats your estimated max`
                                      : ` · go heavier than ${workingWeight} ${units} to beat it`}
                                </span>
                              )}
                              {pr.kind !== "weighted" && <span className="muted"> · beat it with {pr.kind === "hold" ? `${pr.bestValue + 5} sec` : pr.kind === "cardio" ? `${pr.bestValue + 1} min` : `${pr.bestValue + 1} reps`}</span>}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Set logging */}
                      <div className="flex flex-col gap-1.5 sm:pl-[10.5rem]">
                        {entries.map((entry, n) => (
                          <div key={n} className="flex items-center gap-2">
                            <span className="muted small w-12 shrink-0">{item.minutes ? "Time" : `Set ${n + 1}`}</span>
                            {timer && timer.exercise_id === item.exercise_id && timer.index === n ? (
                              <>
                                <span className="num text-3xl" role="timer" aria-live="off">
                                  {formatClock(Math.max(0, Math.floor((tick - timer.started_at) / 1000)))}
                                </span>
                                <span className="muted small">of {formatClock(timer.target_seconds)}</span>
                                <button className="btn btn-sm ml-auto" onClick={cancelTimer}>
                                  Cancel
                                </button>
                                <button className="btn btn-go btn-sm" aria-label="Stop and log" onClick={() => stopTimer()}>
                                  Stop
                                </button>
                              </>
                            ) : (
                              <>
                                {!item.minutes && !hold && (
                                  <select
                                    className="input w-[6.25rem] min-h-10 px-2"
                                    aria-label={`Set ${n + 1} weight in ${units}`}
                                    value={entry.weight}
                                    onChange={(e) => setEntry(item.exercise_id, n, { weight: e.target.value })}
                                  >
                                    {weightOptions(item.exercise_id, units, entry.weight).map((o) => (
                                      <option key={o.value} value={o.value}>
                                        {o.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <select
                                  className="input w-[4.25rem] min-h-10 px-2"
                                  aria-label={item.minutes ? "Minutes" : hold ? `Set ${n + 1} seconds` : `Set ${n + 1} reps`}
                                  value={entry.reps}
                                  onChange={(e) => setEntry(item.exercise_id, n, { reps: e.target.value })}
                                >
                                  {!entry.reps && <option value="">–</option>}
                                  {countOptions(item.minutes ? "minutes" : hold ? "seconds" : "reps", entry.reps).map((v) => (
                                    <option key={v} value={v}>
                                      {v}
                                    </option>
                                  ))}
                                </select>
                                <span className="muted small">{item.minutes ? "min" : hold ? "sec" : "reps"}</span>
                                {timed && !entry.done && (
                                  <button
                                    className="btn btn-sm ml-auto"
                                    disabled={Boolean(timer)}
                                    aria-label={`Start timer for ${ex.name}${item.minutes ? "" : `, set ${n + 1}`}`}
                                    onClick={() => startTimer(item, n)}
                                  >
                                    Timer
                                  </button>
                                )}
                                <button
                                  className={`btn btn-sm ${timed && !entry.done ? "" : "ml-auto"}`}
                                  aria-pressed={entry.done}
                                  style={entry.done ? { background: "var(--plate-green)", borderColor: "var(--plate-green)", color: "#fff" } : undefined}
                                  onClick={() => setEntry(item.exercise_id, n, { done: !entry.done })}
                                >
                                  {entry.done ? "Done" : "Log"}
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                        {item.minutes && entries[0] && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="muted small w-12 shrink-0">Distance</span>
                            <select
                              className="input w-[5.5rem] min-h-10 px-2"
                              aria-label={`${ex.name} distance in ${distanceUnit(units)}`}
                              value={entries[0].distance ?? ""}
                              onChange={(e) => setEntry(item.exercise_id, 0, { distance: e.target.value })}
                            >
                              <option value="">–</option>
                              {distanceOptions(units, entries[0].distance).map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                            <span className="muted small">{distanceUnit(units)}</span>
                            {pace(Number(entries[0].reps), Number(entries[0].distance)) && (
                              <span className="small">
                                Pace {pace(Number(entries[0].reps), Number(entries[0].distance))} per {distanceUnit(units)}
                              </span>
                            )}
                          </div>
                        )}
                        {done && !item.minutes && (
                          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`How did ${ex.name} feel?`}>
                            <span className="muted small">How did that feel?</span>
                            {(
                              [
                                ["easy", "Easy"],
                                ["right", "About right"],
                                ["hard", "Hard"],
                              ] as const
                            ).map(([f, label]) => (
                              <button
                                key={f}
                                className="btn btn-sm"
                                aria-pressed={saved.feel?.[item.exercise_id] === f}
                                style={saved.feel?.[item.exercise_id] === f ? { background: "var(--chalk)", color: "var(--iron)" } : undefined}
                                onClick={() => setFeel(item.exercise_id, f)}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                        {load && platesFor_ === item.exercise_id && (
                          <p className="well small" role="status">
                            <strong>{workingWeight} {units}:</strong> {load.bar} {units} bar + {describePlates(load.perSide)} on each side
                            {load.short > 0 && ` (closest is ${load.total} ${units})`}
                          </p>
                        )}
                        <div className="mt-1 flex flex-wrap gap-2">
                          {!item.minutes && (
                            <button className="btn btn-sm" onClick={() => addSet(item.exercise_id)}>
                              Add set
                            </button>
                          )}
                          {load && (
                            <button
                              className="btn btn-sm"
                              aria-expanded={platesFor_ === item.exercise_id}
                              onClick={() => setPlatesFor(platesFor_ === item.exercise_id ? null : item.exercise_id)}
                            >
                              Plates
                            </button>
                          )}
                          <button className="btn btn-sm" onClick={() => setSheet(item.exercise_id)}>
                            How to
                          </button>
                          {/* Once a set is logged the exercise is done here; swapping would lose it. */}
                          {!entries.some((e) => e.done) && timer?.exercise_id !== item.exercise_id && (
                            <button className="btn btn-sm" onClick={() => swap(item.exercise_id)}>
                              Swap
                            </button>
                          )}
                          <button
                            className="btn btn-sm"
                            aria-expanded={moreFor === item.exercise_id}
                            onClick={() => setMoreFor(moreFor === item.exercise_id ? null : item.exercise_id)}
                          >
                            More
                          </button>
                        </div>
                        {moreFor === item.exercise_id && (
                          <div className="well flex flex-wrap gap-2" role="group" aria-label={`More for ${ex.name}`}>
                            {!isLast && (
                              <button
                                className="btn btn-sm"
                                aria-pressed={Boolean(item.superset_next)}
                                style={item.superset_next ? { borderColor: "var(--plate-blue)", color: "var(--plate-blue)" } : undefined}
                                onClick={() => toggleSuperset(i)}
                              >
                                {item.superset_next ? "Unlink superset" : "Superset with next"}
                              </button>
                            )}
                            {pinKey && (
                              <button
                                className="btn btn-sm"
                                aria-pressed={pinnedHere.has(item.exercise_id)}
                                style={pinnedHere.has(item.exercise_id) ? { borderColor: "var(--accent)", color: "var(--accent)" } : undefined}
                                onClick={() => togglePin(item.exercise_id)}
                              >
                                {pinnedHere.has(item.exercise_id) ? "Kept every week" : "Keep every week"}
                              </button>
                            )}
                            <button className="btn btn-sm" disabled={i === 0} onClick={() => moveExercise(i, -1)}>
                              Move up
                            </button>
                            <button className="btn btn-sm" disabled={isLast} onClick={() => moveExercise(i, 1)}>
                              Move down
                            </button>
                            {!entries.some((e) => e.done) && (
                              <button className="btn btn-sm" style={{ color: "var(--plate-red)" }} onClick={() => removeExercise(item.exercise_id)}>
                                Remove
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>

              <button className="btn w-full" onClick={() => setPicker(true)}>
                {saved.day.exercises.length ? "Add an exercise" : "Add your first exercise"}
              </button>

              <div className="panel flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="muted small">
                    {doneSets ? `${doneSets} sets logged.` : "Tick Log after each set."} Finishing saves the workout to your history.
                  </p>
                  <button className="btn btn-go" disabled={doneSets === 0} onClick={() => finish()}>
                    Finish and log workout
                  </button>
                </div>
                {saved.day.exercises.length > 0 &&
                  (saveName === null ? (
                    <button className="btn btn-sm self-start" onClick={() => setSaveName(saved.day.focus)}>
                      Save as my workout
                    </button>
                  ) : (
                    <form
                      className="flex flex-wrap items-end gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveTemplate(toSaved(saveName, saved.day, clock()));
                        setNotice(`Saved "${saveName.trim() || saved.day.focus}" to My workouts.`);
                        setSaveName(null);
                      }}
                    >
                      <div>
                        <label className="field-label" htmlFor="save-name">
                          Name
                        </label>
                        <input id="save-name" className="input" value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={40} />
                      </div>
                      <button className="btn btn-go btn-sm">Save</button>
                      <button type="button" className="btn btn-sm" onClick={() => setSaveName(null)}>
                        Cancel
                      </button>
                    </form>
                  ))}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="panel flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display">This week by muscle</h2>
          <button
            type="button"
            className="small underline underline-offset-4 lg:hidden"
            aria-expanded={musclesOpen}
            aria-controls="muscle-sets"
            onClick={() => setMusclesOpen((o) => !o)}
          >
            {musclesOpen ? "Hide" : "Show"}
          </button>
        </div>
        <div id="muscle-sets" className={`${musclesOpen ? "flex" : "hidden"} flex-col gap-4 lg:flex`}>
          {state.log.length ? (
            <MuscleSetsChart sets={sets} target={WEEKLY_TARGET[prefs.goal]} />
          ) : (
            <p className="muted">Finish your first workout to see how your sets spread across muscles.</p>
          )}
          <Link href="/learn#weekly-sets" className="small underline underline-offset-4">
            Why weekly sets matter
          </Link>
        </div>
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
                <button
                  className="btn btn-sm px-3"
                  aria-pressed={prefs.rest_sound !== false}
                  aria-label={prefs.rest_sound !== false ? "Sound on. Turn off the end-of-rest sound" : "Sound off. Turn on the end-of-rest sound"}
                  title="End-of-rest sound"
                  onClick={() => {
                    unlockSound();
                    updatePrefs({ rest_sound: prefs.rest_sound === false });
                  }}
                >
                  {prefs.rest_sound !== false ? "Sound" : "Muted"}
                </button>
              </>
            ) : (
              <p className="font-semibold">Rest over. Next set.</p>
            )}
          </div>
        </div>
      )}

      {picker && saved && (
        <ExercisePicker
          available={available}
          exclude={saved.day.exercises.map((e) => e.exercise_id)}
          onPick={addExercise}
          onClose={() => setPicker(false)}
        />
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
