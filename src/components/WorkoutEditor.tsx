"use client";

import { useState } from "react";
import { updateWorkout } from "@/lib/data";
import { buildEdited, toDraft, type DraftSet } from "@/lib/edit";
import { EXERCISES_BY_ID } from "@/lib/exercises";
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
                    <input
                      className="input w-20 min-h-10"
                      inputMode="decimal"
                      aria-label={`${name}, set ${n + 1} weight in ${log.unit}`}
                      placeholder={EXERCISES_BY_ID[ex.exercise_id]?.requires.length ? log.unit : "BW"}
                      value={s.weight}
                      onChange={(e) => setSet(i, n, { weight: e.target.value })}
                    />
                  )}
                  <input
                    className="input w-16 min-h-10"
                    inputMode="numeric"
                    aria-label={`${name}, set ${n + 1} ${unit}`}
                    value={s.reps}
                    onChange={(e) => setSet(i, n, { reps: e.target.value })}
                  />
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
              {!ex.minutes && (
                <button className="btn btn-sm self-start" onClick={() => addSet(i)}>
                  Add set
                </button>
              )}
            </li>
          );
        })}
      </ul>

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
