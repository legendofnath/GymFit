"use client";

import { useState } from "react";
import { EXERCISES, PATTERN_INFO } from "@/lib/exercises";
import { WEEKLY_TARGET, weeklySets } from "@/lib/history";
import { MUSCLE_INFO } from "@/lib/learn";
import { currentGym, gymEquipment, useStore } from "@/lib/store";
import type { Exercise, Muscle } from "@/lib/types";
import { ExerciseSheet, MUSCLE_NAME } from "./ExerciseSheet";
import { MuscleMap, VIEW_OF } from "./MuscleMap";
import { WarmupList } from "./WarmupList";
import { forMuscle } from "@/lib/warmups";

const clock = () => Date.now();

/** Tap a muscle to see what it does and every exercise that trains it. */
export function MuscleExplorer() {
  const state = useStore();
  const gym = currentGym(state);
  const [view, setView] = useState<"front" | "back">("front");
  const [muscle, setMuscle] = useState<Muscle>("chest");
  const [gymOnly, setGymOnly] = useState(Boolean(gym));
  const [mode, setMode] = useState<"explore" | "week">("explore");
  const [show_, setShow] = useState<"train" | "warm-up" | "stretch">("train");
  const [sheet, setSheet] = useState<string | null>(null);
  const [now] = useState(clock);

  const available = gym ? new Set(gymEquipment(state, gym).map((e) => e.id)) : null;
  const canDo = (ex: Exercise) => !available || ex.requires.every((r) => available.has(r));
  const show = (ex: Exercise) => !gymOnly || canDo(ex);

  const primary = EXERCISES.filter((e) => e.muscle === muscle && show(e)).sort(
    (a, b) => b.staple - a.staple || a.difficulty - b.difficulty || a.name.localeCompare(b.name),
  );
  const alsoWorks = EXERCISES.filter((e) => e.secondary.includes(muscle) && e.muscle !== muscle && show(e)).sort(
    (a, b) => b.staple - a.staple || a.name.localeCompare(b.name),
  );
  const byPattern = primary.reduce<Record<string, Exercise[]>>((groups, ex) => {
    (groups[ex.pattern] ??= []).push(ex);
    return groups;
  }, {});

  const sets = weeklySets(state.log, now);
  const target = WEEKLY_TARGET[state.prefs?.goal ?? "bodybuilding"];
  const heat = mode === "week"
    ? (Object.fromEntries(Object.entries(sets).map(([m, v]) => [m, Math.min(1, v / target[1])])) as Partial<Record<Muscle, number>>)
    : undefined;

  function select(m: Muscle) {
    setMuscle(m);
    setView(VIEW_OF[m]);
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="muscles-title">
      <div className="flex flex-col gap-2">
        <h2 id="muscles-title" className="display">
          Muscle map
        </h2>
        <p className="lede">Tap a muscle to see how to train it, warm it up or stretch it.</p>
      </div>

      <div className="choices" role="radiogroup" aria-label="Show">
        {(
          [
            ["train", "Exercises"],
            ["warm-up", "Warm-ups"],
            ["stretch", "Stretches"],
          ] as const
        ).map(([id, label]) => (
          <label key={id} className="choice">
            <input type="radio" name="show" checked={show_ === id} onChange={() => setShow(id)} />
            <span>{label}</span>
          </label>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,320px)_1fr]">
        <div className="panel flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="choices" role="radiogroup" aria-label="View">
              {(["front", "back"] as const).map((v) => (
                <label key={v} className="choice">
                  <input type="radio" name="view" checked={view === v} onChange={() => setView(v)} />
                  <span>{v === "front" ? "Front" : "Back"}</span>
                </label>
              ))}
            </div>
            <div className="choices" role="radiogroup" aria-label="Colour by">
              {(
                [
                  ["explore", "Explore"],
                  ["week", "This week"],
                ] as const
              ).map(([id, label]) => (
                <label key={id} className="choice">
                  <input type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="mx-auto w-full max-w-[260px]">
            <MuscleMap view={view} selected={muscle} onSelect={select} heat={heat} />
          </div>
          {mode === "week" && (
            <p className="muted small">
              Brighter means more hard sets in the last 7 days, up to {target[1]}.
              {state.log.length === 0 && " Log a workout to see this fill in."}
            </p>
          )}
          <label className="sr-only" htmlFor="muscle-pick">
            Choose a muscle
          </label>
          <select id="muscle-pick" className="input" value={muscle} onChange={(e) => select(e.target.value as Muscle)}>
            {(Object.keys(MUSCLE_INFO) as Muscle[]).map((m) => (
              <option key={m} value={m}>
                {MUSCLE_NAME[m]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
          <div className="panel flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="display text-3xl">{MUSCLE_NAME[muscle]}</h3>
              {state.log.length > 0 && (
                <span className="muted small">
                  <span className="num text-lg text-[var(--chalk)]">{Math.round(sets[muscle] * 10) / 10}</span> hard sets this week
                </span>
              )}
            </div>
            <p className="small">{MUSCLE_INFO[muscle]}</p>
            {gym && show_ === "train" && (
              <label className="mt-1 flex items-center gap-2 small">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  style={{ accentColor: "var(--plate-yellow)" }}
                  checked={gymOnly}
                  onChange={(e) => setGymOnly(e.target.checked)}
                />
                Only exercises I can do at {gym.name}
              </label>
            )}
          </div>

          {show_ !== "train" && (
            <div className="flex flex-col gap-2">
              <p className="muted small">
                {show_ === "warm-up"
                  ? "Moving warm-ups for before you train. Do two or three after five minutes of easy cardio."
                  : "Held stretches for after you train. Breathe slowly and stop short of pain."}
              </p>
              <WarmupList items={forMuscle(muscle, show_)} available={available} />
            </div>
          )}

          {show_ === "train" && primary.length === 0 && (
            <p className="muted">No exercises for this muscle with the equipment at your gym. Untick the box to see them all.</p>
          )}

          {show_ === "train" && Object.entries(byPattern).map(([pattern, list]) => (
            <div key={pattern} className="flex flex-col gap-2">
              <h4 className="small font-semibold">
                {PATTERN_INFO[pattern as keyof typeof PATTERN_INFO].name}
                <span className="muted font-normal"> · {list.length}</span>
              </h4>
              <ul className="grid gap-2 sm:grid-cols-2">
                {list.map((ex) => (
                  <li key={ex.id}>
                    <button className="well w-full text-left" onClick={() => setSheet(ex.id)}>
                      <span className="block font-semibold">{ex.name}</span>
                      <span className="muted small">
                        {["", "Beginner", "Intermediate", "Advanced"][ex.difficulty]}
                        {!canDo(ex) && " · not at your gym"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {show_ === "train" && alsoWorks.length > 0 && (
            <details className="panel">
              <summary className="cursor-pointer font-semibold">
                Also works the {MUSCLE_NAME[muscle].toLowerCase()} <span className="muted font-normal">· {alsoWorks.length}</span>
              </summary>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {alsoWorks.map((ex) => (
                  <li key={ex.id}>
                    <button className="well w-full text-left" onClick={() => setSheet(ex.id)}>
                      <span className="block font-semibold">{ex.name}</span>
                      <span className="muted small">Mainly {MUSCLE_NAME[ex.muscle].toLowerCase()}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      {sheet && <ExerciseSheet exerciseId={sheet} units={state.prefs?.units ?? "lb"} onClose={() => setSheet(null)} />}
    </section>
  );
}
