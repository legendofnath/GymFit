"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ExercisePicker } from "@/components/ExercisePicker";
import { dayFromSaved, itemFor, moveItem, type SavedWorkout } from "@/lib/custom";
import { deleteTemplate, saveTemplate, startSession } from "@/lib/data";
import { blankSession } from "@/lib/entries";
import { EXERCISES_BY_ID } from "@/lib/exercises";
import { estimateMinutes } from "@/lib/generator";
import { lastResults } from "@/lib/history";
import { resolveAnchors, startingWeight } from "@/lib/startweights";
import { currentGym, gymEquipment, useStore } from "@/lib/store";
import { countOptions } from "@/lib/weights";

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export default function WorkoutsPage() {
  const state = useStore();
  const router = useRouter();
  const gym = state.hydrated ? currentGym(state) : null;
  const missing = state.hydrated && (!state.body || !state.prefs || !gym);
  useEffect(() => {
    if (missing) router.replace(!state.body || !state.prefs ? "/setup" : "/gym");
  }, [missing, state.body, state.prefs, router]);
  if (!state.hydrated || missing || !gym || !state.prefs) return null;
  return <Workouts />;
}

function Workouts() {
  const state = useStore();
  const router = useRouter();
  const gym = currentGym(state)!;
  const prefs = state.prefs!;
  const units = prefs.units;
  const templates = state.templates ?? [];
  const [editing, setEditing] = useState<SavedWorkout | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmStart, setConfirmStart] = useState<string | null>(null);

  const available = new Set(gymEquipment(state, gym).map((e) => e.id));
  const history = lastResults(state.log);
  const anchors = resolveAnchors(prefs.anchors_kg, state.body, prefs.experience);
  const start = (id: string) => startingWeight(id, anchors, units);
  const doneSets = state.session ? Object.values(state.session.entries ?? {}).reduce((n, l) => n + l.filter((e) => e.done).length, 0) : 0;

  function begin(t: SavedWorkout, force = false) {
    if (!force && doneSets > 0) {
      setConfirmStart(t.id);
      return;
    }
    const day = dayFromSaved(t, units, history, start);
    startSession({ day, gymId: gym.id, goal: prefs.goal, minutes: prefs.session_minutes, start: nowHHMM(), entries: blankSession(day.exercises), started_at: null });
    router.push("/dashboard");
  }

  function newWorkout() {
    setEditing({ id: `t${Date.now().toString(36)}`, name: "My workout", created_at: Date.now(), exercises: [] });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="display">My workouts</h1>
        <p className="lede">
          Workouts you build and save yourself. Start one any day; weights follow what you last lifted.
        </p>
      </div>

      {!editing && (
        <button className="btn btn-go self-start" onClick={newWorkout}>
          Build a new workout
        </button>
      )}

      {editing && (
        <section className="panel flex flex-col gap-4" aria-label="Edit workout">
          <div>
            <label className="field-label" htmlFor="tname">
              Name
            </label>
            <input id="tname" className="input" maxLength={40} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </div>
          {editing.exercises.length === 0 && <p className="muted small">No exercises yet. Add the first one.</p>}
          <ol className="flex flex-col gap-2">
            {editing.exercises.map((e, i) => {
              const ex = EXERCISES_BY_ID[e.exercise_id];
              const set = (patch: Partial<typeof e>) =>
                setEditing({ ...editing, exercises: editing.exercises.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
              return (
                <li key={e.exercise_id} className="well flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{ex?.name ?? e.exercise_id}</span>
                    <span className="flex gap-1">
                      <button className="btn btn-sm px-3" aria-label={`Move ${ex?.name} up`} disabled={i === 0} onClick={() => setEditing({ ...editing, exercises: moveItem(editing.exercises, i, -1) })}>
                        <span aria-hidden>↑</span>
                      </button>
                      <button className="btn btn-sm px-3" aria-label={`Move ${ex?.name} down`} disabled={i === editing.exercises.length - 1} onClick={() => setEditing({ ...editing, exercises: moveItem(editing.exercises, i, 1) })}>
                        <span aria-hidden>↓</span>
                      </button>
                      <button className="btn btn-sm px-3" aria-label={`Remove ${ex?.name}`} onClick={() => setEditing({ ...editing, exercises: editing.exercises.filter((_, k) => k !== i) })}>
                        <span aria-hidden>✕</span>
                      </button>
                    </span>
                  </div>
                  {e.minutes ? (
                    <label className="flex items-center gap-2 small">
                      <select className="input w-[4.5rem] min-h-10 px-2" value={String(e.minutes)} onChange={(ev) => set({ minutes: Number(ev.target.value) })}>
                        {countOptions("minutes", String(e.minutes)).map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      minutes
                    </label>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 small">
                      <select aria-label={`${ex?.name} sets`} className="input w-[4.25rem] min-h-10 px-2" value={String(e.sets)} onChange={(ev) => set({ sets: Number(ev.target.value) })}>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      sets of
                      <select aria-label={`${ex?.name} lowest reps`} className="input w-[4.25rem] min-h-10 px-2" value={String(e.reps?.[0] ?? 8)} onChange={(ev) => set({ reps: [Number(ev.target.value), Math.max(Number(ev.target.value), e.reps?.[1] ?? 12)] })}>
                        {countOptions("reps").map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      to
                      <select aria-label={`${ex?.name} highest reps`} className="input w-[4.25rem] min-h-10 px-2" value={String(e.reps?.[1] ?? 12)} onChange={(ev) => set({ reps: [Math.min(e.reps?.[0] ?? 8, Number(ev.target.value)), Number(ev.target.value)] })}>
                        {countOptions("reps").map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      {ex?.hold ? "× 5 sec" : "reps"}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={() => setPicker(true)}>
              Add an exercise
            </button>
            <button
              className="btn btn-go btn-sm"
              disabled={!editing.exercises.length}
              onClick={() => {
                saveTemplate({ ...editing, name: editing.name.trim() || "My workout" });
                setEditing(null);
              }}
            >
              Save workout
            </button>
            <button className="btn btn-sm" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {templates.length === 0 && !editing ? (
        <section className="panel flex flex-col gap-2">
          <h2 className="display">Nothing saved yet</h2>
          <p className="small">
            Build one here, or tap Save as my workout under any workout on the{" "}
            <Link href="/dashboard" className="underline underline-offset-4">
              Workout screen
            </Link>
            .
          </p>
        </section>
      ) : (
        <ul className="flex flex-col gap-2">
          {templates.map((t) => (
            <li key={t.id} className="panel flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{t.name}</h2>
                <span className="muted small">
                  {t.exercises.length} exercises · about {estimateMinutes({ focus: t.name, exercises: t.exercises })} min
                </span>
              </div>
              <p className="muted small">{t.exercises.map((e) => EXERCISES_BY_ID[e.exercise_id]?.name).filter(Boolean).join(", ")}</p>
              {confirmStart === t.id && (
                <p className="small" role="alert">
                  The workout in progress has logged sets. Starting this discards them.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-go btn-sm" onClick={() => begin(t, confirmStart === t.id)}>
                  {confirmStart === t.id ? "Discard and start" : "Start"}
                </button>
                <button className="btn btn-sm" onClick={() => setEditing(t)}>
                  Edit
                </button>
                {confirmDelete === t.id ? (
                  <>
                    <button className="btn btn-sm" style={{ color: "var(--plate-red)", borderColor: "var(--plate-red)" }} onClick={() => deleteTemplate(t.id)}>
                      Delete
                    </button>
                    <button className="btn btn-sm" onClick={() => setConfirmDelete(null)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <button className="btn btn-sm" onClick={() => setConfirmDelete(t.id)}>
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {picker && editing && (
        <ExercisePicker
          available={available}
          exclude={editing.exercises.map((e) => e.exercise_id)}
          onClose={() => setPicker(false)}
          onPick={(id) => {
            setEditing({ ...editing, exercises: [...editing.exercises, { ...itemFor(id, prefs.goal, units, {}), target_weight: null }] });
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}
