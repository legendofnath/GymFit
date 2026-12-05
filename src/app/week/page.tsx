"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { savePlan, startSession } from "@/lib/data";
import { blankSession } from "@/lib/entries";
import { EXERCISES_BY_ID } from "@/lib/exercises";
import { estimateMinutes, type GeneratorProfile } from "@/lib/generator";
import { lastResults, recentExercises, recommendDay } from "@/lib/history";
import { buildWeekPlan, moveDay, rebuildDay, type WeekPlanState } from "@/lib/plan";
import { SPLITS_BY_ID, defaultSplit } from "@/lib/splits";
import { currentGym, gymEquipment, useStore } from "@/lib/store";
import { weekStart } from "@/lib/week";

const DAY = 86400000;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const clock = () => Date.now();
const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export default function WeekPage() {
  const state = useStore();
  const router = useRouter();
  const gym = state.hydrated ? currentGym(state) : null;
  const missingSetup = state.hydrated && (!state.body || !state.prefs || !gym);
  useEffect(() => {
    if (missingSetup) router.replace(!state.body || !state.prefs ? "/setup" : "/gym");
  }, [missingSetup, state.body, state.prefs, router]);
  if (!state.hydrated || missingSetup || !gym || !state.prefs) return null;
  return <Week />;
}

function Week() {
  const state = useStore();
  const router = useRouter();
  const gym = currentGym(state)!;
  const prefs = state.prefs!;
  const [now] = useState(clock);
  const [open, setOpen] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<null | "week" | { start: number }>(null);

  const start = weekStart(now);
  const todayWeekday = (new Date(now).getDay() + 6) % 7;
  const splitId = prefs.split ?? defaultSplit(prefs.days_per_week, prefs.goal, prefs.experience);
  const split = SPLITS_BY_ID[splitId];
  const plan = state.plan && state.plan.week_start === start ? state.plan : null;
  const available = new Set(gymEquipment(state, gym).map((e) => e.id));
  const profile: GeneratorProfile = { ...prefs };
  const ctx = { history: lastResults(state.log), recent: recentExercises(state.log), seed: String(clock()) };
  const doneSets = state.session ? Object.values(state.session.entries ?? {}).reduce((n, l) => n + l.filter((e) => e.done).length, 0) : 0;

  function planWeek() {
    const startIndex = recommendDay(splitId, state.log, now).dayIndex;
    // Planned from today on, so no day starts out in the past.
    savePlan(buildWeekPlan(profile, available, splitId, startIndex, start, gym.id, ctx, todayWeekday));
    setConfirm(null);
  }

  /** Rebuild every day not yet done, keeping logged days as they are. */
  function rebuildWeek() {
    if (!plan) return;
    let next: WeekPlanState = plan;
    plan.days.forEach((d, i) => {
      if (!d.log_id) next = rebuildDay(next, i, profile, available, { ...ctx, seed: `${ctx.seed}${i}` });
    });
    savePlan(next);
    setConfirm(null);
  }

  function start_(index: number, force = false) {
    if (!plan) return;
    if (!force && doneSets > 0) {
      setConfirm({ start: index });
      return;
    }
    const day = plan.days[index].day;
    startSession({
      day,
      gymId: gym.id,
      goal: prefs.goal,
      minutes: prefs.session_minutes,
      start: nowHHMM(),
      entries: blankSession(day.exercises),
      started_at: null,
      plan_index: index,
    });
    router.push("/dashboard");
  }

  const order = plan ? plan.days.map((d, i) => ({ ...d, index: i })).sort((a, b) => a.weekday - b.weekday) : [];
  const range = `${new Date(start).toLocaleDateString(undefined, { month: "short", day: "numeric" })} to ${new Date(start + 6 * DAY).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="muted">{gym.name}</p>
        <h1 className="display">Week plan</h1>
        <p className="lede">
          Plan the whole week, then each day just open it, train, log and leave. {range}.
        </p>
      </div>

      {!plan ? (
        <section className="panel flex flex-col items-start gap-3">
          <h2 className="display">No plan for this week yet</h2>
          <p className="small">
            {split.name}, {prefs.days_per_week} days a week, {prefs.session_minutes} minutes each, at {gym.name}. Change these in your{" "}
            <Link href="/setup" className="underline underline-offset-4">
              profile
            </Link>
            .
          </p>
          <button className="btn btn-go" onClick={planWeek}>
            Plan this week
          </button>
        </section>
      ) : (
        <>
          <section className="flex flex-wrap items-center justify-between gap-3">
            <p className="muted small">
              {split.name} · {plan.days.filter((d) => d.log_id).length} of {plan.days.length} done
            </p>
            {confirm === "week" ? (
              <div className="flex flex-wrap items-center gap-2" role="alert">
                <span className="small">Rebuild every day not done yet?</span>
                <button className="btn btn-sm" onClick={rebuildWeek}>
                  Rebuild
                </button>
                <button className="btn btn-sm" onClick={() => setConfirm(null)}>
                  Keep
                </button>
              </div>
            ) : (
              <button className="btn btn-sm" onClick={() => setConfirm("week")}>
                Rebuild the whole week
              </button>
            )}
          </section>

          {typeof confirm === "object" && confirm !== null && (
            <div className="well flex flex-col gap-2" role="alert">
              <p className="small">
                The workout in progress has {doneSets === 1 ? "1 logged set" : `${doneSets} logged sets`}. Starting another discards
                {doneSets === 1 ? " it" : " them"}. Finish and log it first to keep {doneSets === 1 ? "it" : "them"}.
              </p>
              <div className="flex gap-2">
                <button className="btn btn-sm" onClick={() => setConfirm(null)}>
                  Keep it
                </button>
                <button className="btn btn-sm" style={{ borderColor: "var(--plate-red)", color: "var(--plate-red)" }} onClick={() => start_(confirm.start, true)}>
                  Discard and start
                </button>
              </div>
            </div>
          )}

          <ol className="flex flex-col gap-2">
            {WEEKDAYS.map((name, wd) => {
              const date = new Date(start + wd * DAY + 12 * 3600000);
              const planned = order.find((d) => d.weekday === wd);
              const label = `${name}, ${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
              if (!planned) {
                return (
                  <li key={wd} className="well flex items-center justify-between gap-3 py-3">
                    <span className="small">
                      <span className="font-semibold">{label}</span>
                      {wd === todayWeekday && <span style={{ color: "var(--plate-yellow)" }}> · today</span>}
                    </span>
                    <span className="muted small">Rest</span>
                  </li>
                );
              }
              const i = planned.index;
              const status = planned.log_id ? "Done" : wd === todayWeekday ? "Today" : wd < todayWeekday ? "Missed" : "Upcoming";
              const color = status === "Done" ? "var(--plate-green)" : status === "Today" ? "var(--plate-yellow)" : status === "Missed" ? "var(--plate-red)" : "var(--slate)";
              const expanded = open === i;
              return (
                <li key={wd} className="panel flex flex-col gap-3 p-4" style={status === "Today" ? { outline: "1.5px solid var(--plate-yellow)" } : undefined}>
                  <button className="flex w-full items-start justify-between gap-3 text-left" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : i)}>
                    <span>
                      <span className="muted small block">{label}</span>
                      <span className="block text-lg font-semibold">{planned.day.focus}</span>
                      <span className="muted small">
                        {planned.day.exercises.length} exercises · about {estimateMinutes(planned.day)} min
                      </span>
                    </span>
                    <span className="small font-semibold" style={{ color }}>
                      {status}
                    </span>
                  </button>

                  {expanded && (
                    <ul className="flex flex-col gap-1">
                      {planned.day.exercises.map((e) => (
                        <li key={e.exercise_id} className="flex justify-between gap-3 border-b py-1.5 small" style={{ borderColor: "var(--edge)" }}>
                          <span>{EXERCISES_BY_ID[e.exercise_id]?.name}</span>
                          <span className="muted shrink-0">
                            {e.minutes ? `${e.minutes} min` : `${e.sets} × ${e.reps?.[0] === e.reps?.[1] ? e.reps?.[0] : `${e.reps?.[0]}–${e.reps?.[1]}`}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {!planned.log_id && (
                    <div className="flex flex-wrap items-center gap-2">
                      {state.session?.plan_index === i ? (
                        <Link href="/dashboard" className="btn btn-go btn-sm">
                          Continue
                        </Link>
                      ) : (
                        <button className={`btn btn-sm ${status === "Today" ? "btn-go" : ""}`} onClick={() => start_(i)}>
                          Start
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => savePlan(rebuildDay(plan, i, profile, available, ctx))}>
                        Rebuild this day
                      </button>
                      <label className="sr-only" htmlFor={`move-${i}`}>
                        Move {planned.day.focus} to another day
                      </label>
                      <select id={`move-${i}`} className="input w-auto min-h-9 py-1 text-sm" value={wd} onChange={(e) => savePlan(moveDay(plan, i, Number(e.target.value)))}>
                        {WEEKDAYS.map((n, k) => (
                          <option key={k} value={k}>
                            {k === wd ? `On ${n}` : `Move to ${n}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
