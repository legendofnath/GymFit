"use client";

import { useState } from "react";
import { ProgressChart } from "@/components/Charts";
import { deleteBodyWeight, logBodyWeight } from "@/lib/data";
import { kgToLb, lbToKg, type BodyEntry } from "@/lib/store";
import type { Units } from "@/lib/types";

const show = (kg: number, units: Units) => (units === "lb" ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 10) / 10);
const OPTIONS: Record<Units, string[]> = {
  lb: Array.from({ length: (450 - 70) * 2 + 1 }, (_, i) => String(70 + i / 2)),
  kg: Array.from({ length: (200 - 30) * 5 + 1 }, (_, i) => String(Math.round((30 + i / 5) * 10) / 10)),
};
const short = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

/** Log body weight whenever you like; each entry keeps the date it was logged. */
export function BodyWeightLog({ entries, units, profileKg }: { entries: BodyEntry[]; units: Units; profileKg: number | null }) {
  const latestKg = entries[0]?.weight_kg ?? profileKg;
  const start = latestKg ? String(units === "lb" ? Math.round(kgToLb(latestKg) * 2) / 2 : Math.round(latestKg * 5) / 5) : units === "lb" ? "170" : "77";
  const [value, setValue] = useState(start);
  const [saved, setSaved] = useState(false);
  const opts = OPTIONS[units].includes(value) ? OPTIONS[units] : [...OPTIONS[units], value].sort((a, b) => Number(a) - Number(b));

  const sorted = [...entries].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  const last = sorted.at(-1);
  const change = first && last && first !== last ? show(last.weight_kg, units) - show(first.weight_kg, units) : null;

  return (
    <section className="panel flex flex-col gap-4" aria-labelledby="bw-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="bw-title" className="display">
          Body weight
        </h2>
        {last && (
          <p className="small">
            <span className="num text-2xl">{show(last.weight_kg, units)}</span> {units}
            <span className="muted"> on {short(last.date)}</span>
            {change !== null && (
              <span className="muted">
                {" "}
                · {change > 0 ? "+" : change < 0 ? "−" : ""}
                {Math.abs(Math.round(change * 10) / 10)} {units} since {short(first.date)}
              </span>
            )}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="field-label" htmlFor="bw-value">
            Today&apos;s weight ({units})
          </label>
          <select id="bw-value" className="input w-32" value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); }}>
            {opts.map((v) => (
              <option key={v} value={v}>
                {v} {units}
              </option>
            ))}
          </select>
        </div>
        <button
          className="btn btn-go btn-sm"
          onClick={() => {
            const n = Number(value);
            logBodyWeight(units === "lb" ? lbToKg(n) : n, Date.now());
            setSaved(true);
          }}
        >
          Log weight
        </button>
        {saved && (
          <span className="small" role="status">
            Logged for today.
          </span>
        )}
      </div>

      {sorted.length > 1 && (
        <ProgressChart
          caption={`Body weight (${units})`}
          unitLabel={units}
          points={sorted.slice(-30).map((e) => ({ label: short(e.date), value: show(e.weight_kg, units), title: short(e.date) }))}
        />
      )}

      {entries.length > 0 ? (
        <ul className="flex flex-col">
          {entries.slice(0, 8).map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 border-b py-1.5 small" style={{ borderColor: "var(--edge)" }}>
              <span className="muted">
                {new Date(e.at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })},{" "}
                {new Date(e.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
              </span>
              <span className="flex items-center gap-3">
                <span>
                  {show(e.weight_kg, units)} {units}
                </span>
                <button className="btn btn-sm px-3" aria-label={`Delete the entry from ${short(e.date)}`} title="Delete" onClick={() => deleteBodyWeight(e.id)}>
                  <span aria-hidden>✕</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Log your weight as often as you like. Each entry is saved with the date you logged it.</p>
      )}
    </section>
  );
}
