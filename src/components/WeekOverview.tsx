"use client";

import { useState } from "react";
import { MuscleSetsChart } from "@/components/Charts";
import { WEEKLY_TARGET, type WorkoutLog } from "@/lib/history";
import type { Goal, Units } from "@/lib/types";
import { weekStart, weekSummary } from "@/lib/week";

const DAY = 86400000;
const fmtDay = (ts: number, opts: Intl.DateTimeFormatOptions) => new Date(ts).toLocaleDateString(undefined, opts);
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

/** One week of training: totals against the week before, muscles worked, and new records. */
export function WeekOverview({ logs, units, goal, now }: { logs: WorkoutLog[]; units: Units; goal: Goal; now: number }) {
  const [offset, setOffset] = useState(0);
  const start = weekStart(now, offset);
  const s = weekSummary(logs, start, units);
  const last = new Date(s.end - DAY);
  const label =
    offset === 0 ? "This week" : offset === -1 ? "Last week" : `Week of ${fmtDay(start, { month: "short", day: "numeric" })}`;
  const range = `${fmtDay(start, { month: "short", day: "numeric" })} to ${fmtDay(last.getTime(), { month: "short", day: "numeric" })}`;
  const firstLog = logs.length ? Math.min(...logs.map((l) => l.finished_at)) : now;

  const tiles = [
    { label: "Workouts", value: String(s.workouts), cur: s.workouts, prev: s.previous.workouts, fmt: (n: number) => String(n) },
    { label: "Time in the gym", value: hm(s.minutes), cur: s.minutes, prev: s.previous.minutes, fmt: hm },
    { label: `Weight moved (${units})`, value: s.volume.toLocaleString(), cur: s.volume, prev: s.previous.volume, fmt: (n: number) => `${n.toLocaleString()} ${units}` },
    { label: "Calories, about", value: s.kcal ? s.kcal.toLocaleString() : "–", cur: s.kcal, prev: s.previous.kcal, fmt: (n: number) => n.toLocaleString() },
    { label: "Hard sets", value: String(s.sets), cur: s.sets, prev: s.previous.sets, fmt: (n: number) => String(n) },
  ];

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start + i * DAY + 12 * 3600000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { d, key, logs: s.logs.filter((l) => l.date === key) };
  });

  return (
    <section className="panel flex flex-col gap-5" aria-labelledby="week-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="week-title" className="display">
            {label}
          </h2>
          <p className="muted small">{range}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-sm" onClick={() => setOffset(offset - 1)} disabled={start <= weekStart(firstLog, 0)} aria-label="Previous week">
            ‹ Previous
          </button>
          <button className="btn btn-sm" onClick={() => setOffset(offset + 1)} disabled={offset >= 0} aria-label="Next week">
            Next ›
          </button>
        </div>
      </div>

      <ol className="grid grid-cols-7 gap-1" aria-label="Days trained">
        {days.map(({ d, key, logs: dl }) => (
          <li
            key={key}
            className="flex flex-col items-center gap-1 rounded-[10px] px-1 py-2 text-center"
            style={{ background: dl.length ? "color-mix(in srgb, var(--plate-yellow) 18%, var(--steel-2))" : "var(--steel-2)" }}
            title={dl.length ? dl.map((l) => l.focus).join(", ") : "Rest"}
          >
            <span className="muted text-xs">{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
            <span className="num text-lg leading-none">{d.getDate()}</span>
            <span className="text-[10px] leading-tight" style={{ color: dl.length ? "var(--plate-yellow)" : "var(--slate)" }}>
              {dl.length ? `${dl[0].focus.split(/[ ,]/)[0]}${dl.length > 1 ? ` +${dl.length - 1}` : ""}` : "Rest"}
            </span>
          </li>
        ))}
      </ol>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {tiles.map((t) => {
          const diff = t.cur - t.prev;
          return (
            <div key={t.label} className="well last:col-span-2 sm:last:col-span-1">
              <dt className="muted small leading-tight">{t.label}</dt>
              <dd className="num text-3xl">{t.value}</dd>
              <dd className="muted text-xs">
                {s.previous.workouts === 0 && t.prev === 0
                  ? "nothing the week before"
                  : diff === 0
                    ? "same as the week before"
                    : `${diff > 0 ? "+" : "−"}${t.fmt(Math.abs(diff))} vs the week before`}
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="flex flex-col gap-2">
        <h3>New records</h3>
        {s.records.length ? (
          <ul className="flex flex-col gap-1">
            {s.records.map((r, i) => (
              <li key={i} className="flex justify-between gap-3 border-b py-1.5 small" style={{ borderColor: "var(--edge)" }}>
                <span>{r.text}</span>
                <span className="muted shrink-0">{fmtDay(new Date(r.date + "T12:00").getTime(), { weekday: "short" })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">
            {s.workouts ? "No new records this week. Records count heaviest sets, best estimated max, most reps at a weight, and longest holds or cardio." : "No workouts logged this week."}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3>Muscles worked</h3>
        {s.workouts ? (
          <MuscleSetsChart sets={s.muscles} target={WEEKLY_TARGET[goal]} period={offset === 0 ? "this week so far" : "that week"} />
        ) : (
          <p className="muted small">Nothing logged.</p>
        )}
      </div>
    </section>
  );
}
