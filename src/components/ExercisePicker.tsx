"use client";

import { useEffect, useRef, useState } from "react";
import { EQUIPMENT_BY_ID } from "@/lib/catalog";
import { EXERCISES } from "@/lib/exercises";
import type { Muscle } from "@/lib/types";
import { MUSCLE_NAME } from "./ExerciseSheet";

const MUSCLES: Muscle[] = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core", "cardio"];

/** Search the whole library and pick an exercise to add. */
export function ExercisePicker({
  available,
  exclude = [],
  title = "Add an exercise",
  onPick,
  onClose,
}: {
  /** Equipment at the gym; null shows everything. */
  available: Set<string> | null;
  /** Ids already in the workout. */
  exclude?: string[];
  title?: string;
  onPick: (exerciseId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | "">("");
  const [gymOnly, setGymOnly] = useState(Boolean(available));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const list = EXERCISES.filter((ex) => {
    if (exclude.includes(ex.id)) return false;
    if (muscle && ex.muscle !== muscle && !ex.secondary.includes(muscle)) return false;
    if (gymOnly && available && !ex.requires.every((r) => available.has(r))) return false;
    const text = `${ex.name} ${MUSCLE_NAME[ex.muscle]} ${ex.requires.map((r) => EQUIPMENT_BY_ID[r]?.name ?? r).join(" ")}`.toLowerCase();
    return words.every((w) => text.includes(w));
  }).sort((a, b) => (muscle ? Number(b.muscle === muscle) - Number(a.muscle === muscle) : 0) || b.staple - a.staple || a.name.localeCompare(b.name));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        className="sheet panel flex h-[85vh] w-full max-w-xl flex-col gap-3 rounded-b-none sm:rounded-b-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="picker-title" className="display text-3xl">
            {title}
          </h2>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <label className="sr-only" htmlFor="picker-search">
          Search exercises
        </label>
        <input
          id="picker-search"
          ref={inputRef}
          className="input"
          type="search"
          placeholder="Search: incline, cable, glutes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="picker-muscle">
            Muscle
          </label>
          <select id="picker-muscle" className="input w-auto" value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle | "")}>
            <option value="">All muscles</option>
            {MUSCLES.map((m) => (
              <option key={m} value={m}>
                {MUSCLE_NAME[m]}
              </option>
            ))}
          </select>
          {available && (
            <label className="flex items-center gap-2 small">
              <input type="checkbox" className="h-5 w-5" style={{ accentColor: "var(--plate-yellow)" }} checked={gymOnly} onChange={(e) => setGymOnly(e.target.checked)} />
              Only what my gym has
            </label>
          )}
        </div>
        <p className="muted small">{list.length === 1 ? "1 exercise" : `${list.length} exercises`}</p>
        <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1">
          {list.map((ex) => (
            <li key={ex.id}>
              <button className="well flex w-full items-center justify-between gap-3 text-left" onClick={() => onPick(ex.id)}>
                <span className="min-w-0">
                  <span className="block font-semibold">{ex.name}</span>
                  <span className="muted small block truncate">
                    {MUSCLE_NAME[ex.muscle]} · {ex.requires.length ? ex.requires.map((r) => EQUIPMENT_BY_ID[r]?.name ?? r).join(", ") : "Body weight"}
                  </span>
                </span>
                <span className="btn btn-sm shrink-0" aria-hidden>
                  Add
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
