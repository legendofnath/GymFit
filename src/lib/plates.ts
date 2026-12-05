/** Which plates to load on each side of a barbell for a target weight. */

import type { Units } from "./types";

export const BAR: Record<Units, number> = { lb: 45, kg: 20 };
const PLATES: Record<Units, number[]> = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };

export interface PlateLoad {
  bar: number;
  /** Plates for ONE side, heaviest first. */
  perSide: number[];
  /** What the bar and plates actually add up to. */
  total: number;
  /** Target minus what can be loaded (0 when exact). */
  short: number;
}

export function platesFor(target: number, unit: Units, bar = BAR[unit]): PlateLoad {
  let side = Math.max(0, (target - bar) / 2);
  const perSide: number[] = [];
  for (const p of PLATES[unit]) {
    while (side >= p - 1e-9) {
      perSide.push(p);
      side = Math.round((side - p) * 1000) / 1000;
    }
  }
  const total = bar + 2 * perSide.reduce((a, b) => a + b, 0);
  return { bar, perSide, total, short: Math.round((Math.max(target, bar) - total) * 100) / 100 };
}

/** "45 + 25 + 10" grouped as "2 × 45, 10". */
export function describePlates(perSide: number[]): string {
  if (!perSide.length) return "no plates";
  const counts = new Map<number, number>();
  for (const p of perSide) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts].map(([p, n]) => (n > 1 ? `${n} × ${p}` : `${p}`)).join(", ");
}
