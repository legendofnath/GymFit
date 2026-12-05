"use client";

import { useState } from "react";
import { updateWorkout } from "@/lib/data";
import { MUSCLE_NAME } from "@/components/ExerciseSheet";
import { addedExercise, buildEdited, toDraft, type DraftSet } from "@/lib/edit";
import { EXERCISES, EXERCISES_BY_ID } from "@/lib/exercises";
import type { Muscle } from "@/lib/types";
import { countOptions, distanceOptions, distanceUnit, weightOptions } from "@/lib/weights";
import type { WorkoutLog } from "@/lib/history";

const isHold = (id: string) => Boolean(EXERCISES_BY_ID[id]?.hold);

/** Edit the sets, weights, reps and times of a finished workout. */
export function WorkoutEditor({
  log,
  weightKg,
  onDone,
}: {
  log: WorkoutLog;
  weightKg: number | null | undefined;
  onDone: (saved: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => toDraft(log));
  const [error, setError] = useState<string | null>(null);

  const setSet = (i: number, n: number, patch: Partial<DraftSet>) =>
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, j) => (j === i ? { ...ex, sets: ex.sets.map((s, k) => (k === n ? { ...s, ...patch } : s)) } : ex)),
    }));
  const removeSet = (i: number, n: number) =>
    setDraft((d) => ({ ...d, exercises: d.exercises.map((ex, j) => (j === i ? { ...ex, sets: ex.sets.filter((_, k) => k !== n) } : ex)) }));
  const addSet = (i: number) =>
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, j) => (j === i ? { ...ex, sets: [...ex.sets, { ...(ex.sets.at(-1) ?? { weight: "", reps: "" }) }] } : ex)),
    }));
  const addExercise = (id: string) =>
    id && setDraft((d) => (d.exercises.some((e) => e.exercise_id === id) ? d : { ...d, exercises: [...d.exercises, addedExercise(id)] }));
  const groups = (Object.keys(MUSCLE_NAME) as Muscle[]).map((m) => ({
    muscle: m,
    items: EXERCISES.filter((e) => e.muscle === m && !draft.exercises.some((d) => d.exercise_id === e.id)).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  }));
  const removeExercise = (i: number) => setDraft((d) => ({ ...d, exercises: d.exercises.filter((_, j) => j !== i) }));

  function save() {
    const result = buildEdited(log, draft, weightKg, Date.now());
    if (typeof result === "string") {
      setError(result);
      return;
    }
    updateWorkout(result);
    onDone(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="field-label" htmlFor={`date-${log.id}`}>
            Date
          </label>
          <input id={`date-${log.id}`} type="date" className="input" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        </div>
        <div>
          <label className="field-label" htmlFor={`start-${log.id}`}>
            Started
          </label>
          <input id={`start-${log.id}`} type="time" className="input" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
        </div>
        <div>
          <label className="field-label" htmlFor={`end-${log.id}`}>
            Finished
          </label>
          <input id={`end-${log.id}`} type="time" className="input" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {draft.exercises.map((ex, i) => {
          const name = EXERCISES_BY_ID[ex.exercise_id]?.name ?? ex.exercise_id;
          const hold = !ex.minutes && isHold(ex.exercise_id);
          const unit = ex.minutes ? "min" : hold ? "sec" : "reps";
          return (
            <li key={ex.exercise_id} className="well flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{name}</p>
                <button className="btn btn-sm shrink-0" aria-label={`Remove ${name} from this workout`} onClick={() => removeExercise(i)}>
                  Remove
                </button>
              </div>
              {ex.sets.map((s, n) => (
                <div key={n} className="flex items-center gap-2">
                  <span className="muted small w-12 shrink-0">{ex.minutes ? "Time" : `Set ${n + 1}`}</span>
                  {!ex.minutes && !hold && (
                    <select
                      className="input w-[6.25rem] min-h-10 px-2"
                      aria-label={`${name}, set ${n + 1} weight in ${log.unit}`}
                      value={s.weight}
                      onChange={(e) => setSet(i, n, { weight: e.target.value })}
                    >
                      {weightOptions(ex.exercise_id, log.unit, s.weight).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    className="input w-[4.25rem] min-h-10 px-2"
                    aria-label={`${name}, set ${n + 1} ${unit}`}
                    value={s.reps}
                    onChange={(e) => setSet(i, n, { reps: e.target.value })}
                  >
                    {!s.reps && <option value="">–</option>}
                    {countOptions(ex.minutes ? "minutes" : hold ? "seconds" : "reps", s.reps).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <span className="muted small">{unit}</span>
                  {!ex.minutes && (
                    <button
                      className="btn btn-sm ml-auto px-3"
                      aria-label={`Remove ${name} set ${n + 1}`}
                      title="Remove this set"
                      onClick={() => removeSet(i, n)}
                    >
                      <span aria-hidden>✕</span>
                    </button>
                  )}
                </div>
              ))}
              {ex.minutes !== null && (
                <div className="flex items-center gap-2">
                  <span className="muted small w-12 shrink-0">Distance</span>
                  <select
                    className="input w-[5.5rem] min-h-10 px-2"
                    aria-label={`${name} distance in ${distanceUnit(log.unit)}`}
                    value={ex.distance ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, exercises: d.exercises.map((x, j) => (j === i ? { ...x, distance: e.target.value } : x)) }))}
                  >
                    <option value="">–</option>
                    {distanceOptions(log.unit, ex.distance).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <span className="muted small">{distanceUnit(log.unit)}</span>
                </div>
              )}
              {!ex.minutes && (
                <button className="btn btn-sm self-start" onClick={() => addSet(i)}>
                  Add set
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div>
        <label className="field-label" htmlFor={`add-${log.id}`}>
          Forgot an exercise? Add it
        </label>
        <select id={`add-${log.id}`} className="input" value="" onChange={(e) => addExercise(e.target.value)}>
          <option value="">Choose an exercise</option>
          {groups
            .filter((g) => g.items.length)
            .map((g) => (
              <optgroup key={g.muscle} label={MUSCLE_NAME[g.muscle]}>
                {g.items.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </optgroup>
            ))}
        </select>
      </div>

      {error && (
        <p className="small" role="alert" style={{ color: "var(--plate-red)" }}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-go btn-sm" onClick={save}>
          Save changes
        </button>
        <button className="btn btn-sm" onClick={() => onDone(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
