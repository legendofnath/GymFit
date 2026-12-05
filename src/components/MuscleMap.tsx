"use client";

import type { Muscle } from "@/lib/types";
import { MUSCLE_NAME } from "./ExerciseSheet";

type View = "front" | "back";

/**
 * Left-side shapes of each muscle on a 200 × 420 figure; each is mirrored to the
 * right side. An original stylised drawing, not taken from any anatomy source.
 */
const REGIONS: Record<View, { muscle: Muscle; d: string; mirror?: boolean }[]> = {
  front: [
    { muscle: "shoulders", d: "M76 66 C63 68 55 79 55 94 L66 99 C67 87 71 79 80 73 Z", mirror: true },
    { muscle: "chest", d: "M81 71 L98.5 71 L98.5 104 C89 109 77 107 69 99 C68 87 72 78 81 71 Z", mirror: true },
    { muscle: "biceps", d: "M55 98 L66 102 C66 117 64 129 60 137 L49 135 C49 120 51 108 55 98 Z", mirror: true },
    { muscle: "core", d: "M86.5 110 L98.5 112 L98.5 172 L88 170 C86 151 85.5 129 86.5 110 Z", mirror: true },
    { muscle: "core", d: "M71 104 C77 108 82 110 84.5 112 L86 168 L77 163 C73 145 71 125 71 104 Z", mirror: true },
    { muscle: "quads", d: "M74 184 L98.5 190 L97 252 C90 260 80 258 75 250 C71 229 71 206 74 184 Z", mirror: true },
    { muscle: "calves", d: "M77 272 L93 272 C94 292 92 312 89 330 L81 330 C77 312 75 292 77 272 Z", mirror: true },
  ],
  back: [
    { muscle: "back", d: "M90 58 L98.5 58 L98.5 108 L84 92 L74 70 Z", mirror: true },
    { muscle: "shoulders", d: "M76 66 C63 68 55 79 55 94 L66 99 C67 87 71 79 80 73 Z", mirror: true },
    { muscle: "back", d: "M72 94 L84 97 L98.5 113 L98.5 142 L86 152 C77 141 71 119 72 94 Z", mirror: true },
    { muscle: "triceps", d: "M55 98 L66 102 C66 117 64 129 60 137 L49 135 C49 120 51 108 55 98 Z", mirror: true },
    { muscle: "back", d: "M88 152 L98.5 146 L98.5 174 L88 174 Z", mirror: true },
    { muscle: "glutes", d: "M76 178 L98.5 180 L98.5 212 C89 218 79 214 75 205 C73 195 73 186 76 178 Z", mirror: true },
    { muscle: "hamstrings", d: "M75 214 L97 218 L96 260 C88 264 80 262 76 254 C73 239 73 226 75 214 Z", mirror: true },
    { muscle: "calves", d: "M76 270 L95 270 C96 290 94 308 90 322 L81 322 C77 306 74 288 76 270 Z", mirror: true },
  ],
};

/** The figure's outline: head, neck, torso, arms and legs. */
const BODY =
  "M100 8 C112 8 120 18 120 32 C120 44 114 52 108 56 L108 62 C118 64 130 64 138 70 C147 76 151 86 151 98 L154 136 L157 176 L150 178 L145 142 L140 112 L134 160 L132 182 L134 190 L132 256 L126 272 L124 334 L128 346 L104 346 L106 334 L102 268 L100 196 L98 268 L94 334 L96 346 L72 346 L76 334 L74 272 L68 256 L66 190 L68 182 L66 160 L60 112 L55 142 L50 178 L43 176 L46 136 L49 98 C49 86 53 76 62 70 C70 64 82 64 92 62 L92 56 C86 52 80 44 80 32 C80 18 88 8 100 8 Z";

export function MuscleMap({
  view,
  selected,
  onSelect,
  heat,
}: {
  view: View;
  selected: Muscle | null;
  onSelect: (m: Muscle) => void;
  /** 0 to 1 per muscle; when given, muscles are shaded by it. */
  heat?: Partial<Record<Muscle, number>>;
}) {
  const fill = (m: Muscle) => {
    if (m === selected) return "var(--plate-yellow)";
    if (heat) return `color-mix(in srgb, var(--plate-yellow) ${Math.round((heat[m] ?? 0) * 70)}%, #4a5668)`;
    return "#4a5668";
  };

  return (
    <svg viewBox="0 0 200 360" className="muscle-map w-full" role="group" aria-label={`Muscles, ${view} view`}>
      <path d={BODY} fill="var(--steel-2)" stroke="var(--edge)" strokeWidth="1.5" />
      {view === "front" && (
        <path d="M92 40 Q100 46 108 40" fill="none" stroke="var(--edge)" strokeWidth="1.5" strokeLinecap="round" />
      )}
      {REGIONS[view].map((r, i) =>
        [false, r.mirror].filter((v, k) => k === 0 || v).map((mirrored, k) => (
          <path
            key={`${i}-${k}`}
            d={r.d}
            transform={mirrored ? "translate(200 0) scale(-1 1)" : undefined}
            fill={fill(r.muscle)}
            stroke="var(--iron)"
            strokeWidth="1.5"
            strokeLinejoin="round"
            className="muscle-region"
            role="button"
            tabIndex={k === 0 ? 0 : -1}
            aria-label={MUSCLE_NAME[r.muscle]}
            aria-pressed={r.muscle === selected}
            onClick={() => onSelect(r.muscle)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(r.muscle);
              }
            }}
          >
            <title>{MUSCLE_NAME[r.muscle]}</title>
          </path>
        )),
      )}
    </svg>
  );
}

/** Muscles shown on each view, for choosing which view a selection belongs to. */
export const VIEW_OF: Record<Muscle, View> = {
  chest: "front",
  shoulders: "front",
  biceps: "front",
  core: "front",
  quads: "front",
  calves: "front",
  back: "back",
  triceps: "back",
  glutes: "back",
  hamstrings: "back",
  cardio: "front",
};
