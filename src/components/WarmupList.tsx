"use client";

import { EQUIPMENT_BY_ID } from "@/lib/catalog";
import type { Warmup } from "@/lib/warmups";

/** Warm-ups or stretches to read and follow. Nothing here is logged. */
export function WarmupList({ items, available, flat = false }: { items: Warmup[]; available?: Set<string> | null; flat?: boolean }) {
  return (
    <ol className={`flex flex-col ${flat ? "" : "gap-2"}`}>
      {items.map((x) => {
        const missing = (x.needs ?? []).filter((n) => available && !available.has(n));
        return (
          <li key={x.id} className={flat ? "flex flex-col gap-1 border-t py-3" : "well flex flex-col gap-1"} style={flat ? { borderColor: "var(--edge)" } : undefined}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold">{x.name}</span>
              <span className="num text-lg" style={{ color: "var(--plate-yellow)" }}>
                {x.dose}
              </span>
            </div>
            <p className="small">{x.how}</p>
            {x.needs && (
              <p className="muted text-xs">
                Needs {x.needs.map((n) => EQUIPMENT_BY_ID[n]?.name.toLowerCase() ?? n).join(", ")}
                {missing.length > 0 && " · not listed at your gym"}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
