"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  cmToFtIn,
  currentGym,
  ftInToCm,
  kgToLb,
  lbToKg,
  useStore,
  type Body,
  type Preferences,
} from "@/lib/store";
import { BackupPanel } from "@/components/BackupPanel";
import { saveProfile, updatePrefs } from "@/lib/data";
import { EXERCISES_BY_ID } from "@/lib/exercises";
import { TARGETS, TARGETS_BY_ID, splitForTarget, targetForGoal, type TargetId } from "@/lib/targets";
import { SPLITS_BY_ID } from "@/lib/splits";
import { MUSCLE_NAME } from "@/components/ExerciseSheet";
import { ANCHOR_NAME, resolveAnchors, type Anchor, type Anchors } from "@/lib/startweights";
import type { AvoidTag, Goal, Muscle, Units, Variety } from "@/lib/types";

const FOCUS_MUSCLES: Muscle[] = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core"];
const VARIETY: { id: Variety; name: string; detail: string }[] = [
  { id: "steady", name: "Steady", detail: "The same exercises each week, so you can add weight to them." },
  { id: "balanced", name: "Balanced", detail: "Main lifts stay the same; smaller exercises rotate." },
  { id: "fresh", name: "Fresh", detail: "New exercises most sessions." },
];
const ANCHOR_RANGE: Record<Units, number[]> = {
  lb: Array.from({ length: 140 }, (_, i) => 20 + i * 5),
  kg: Array.from({ length: 140 }, (_, i) => 10 + i * 2.5),
};



const AVOID: { id: AvoidTag; name: string }[] = [
  { id: "overhead", name: "Pressing overhead" },
  { id: "spinal_load", name: "Heavy load on my back" },
  { id: "deep_knee", name: "Deep knee bends" },
  { id: "jumping", name: "Jumping" },
];

function toNumber(value: string): number | null {
  const n = Number(value);
  return value.trim() === "" || !Number.isFinite(n) || n <= 0 ? null : n;
}

export default function SetupPage() {
  const state = useStore();
  if (!state.hydrated) return null;
  // Keyed so the form starts from saved values once the browser state is read.
  return <SetupForm key="setup" />;
}

function SetupForm() {
  const state = useStore();
  const router = useRouter();
  const editing = Boolean(state.body && state.prefs);
  const [step, setStep] = useState<1 | 2>(1);

  const savedBody = state.body;
  const savedPrefs = state.prefs;
  const [units, setUnits] = useState<Units>(savedPrefs?.units ?? "lb");
  const [age, setAge] = useState(savedBody?.age ? String(savedBody.age) : "");
  const [sex, setSex] = useState<Body["sex"]>(savedBody?.sex ?? "unspecified");
  const ftIn = savedBody?.height_cm ? cmToFtIn(savedBody.height_cm) : null;
  const [heightFt, setHeightFt] = useState(ftIn ? String(ftIn.ft) : "");
  const [heightIn, setHeightIn] = useState(ftIn ? String(ftIn.in) : "");
  const [heightCm, setHeightCm] = useState(savedBody?.height_cm ? String(Math.round(savedBody.height_cm)) : "");
  const [weight, setWeight] = useState(
    savedBody?.weight_kg
      ? String(units === "lb" ? kgToLb(savedBody.weight_kg) : Math.round(savedBody.weight_kg))
      : "",
  );

  const [target, setTarget] = useState<TargetId>(savedPrefs?.target ?? targetForGoal(savedPrefs?.goal ?? "general"));
  const goal: Goal = TARGETS_BY_ID[target].goal;
  const [experience, setExperience] = useState<1 | 2 | 3>(savedPrefs?.experience ?? 1);
  const [days, setDays] = useState(savedPrefs?.days_per_week ?? 3);
  const [minutes, setMinutes] = useState(savedPrefs?.session_minutes ?? 60);
  const [avoid, setAvoid] = useState<AvoidTag[]>(savedPrefs?.avoid ?? []);
  const [focus, setFocus] = useState<Muscle[]>(savedPrefs?.focus ?? []);

  /** Choosing a target also sets the muscles it gives extra work; they can still be changed. */
  function chooseTarget(id: TargetId) {
    setTarget(id);
    setFocus(TARGETS_BY_ID[id].focus);
  }
  const [variety, setVariety] = useState<Variety>(savedPrefs?.variety ?? "balanced");
  const toUnit = (kg: number) => (units === "lb" ? Math.round((kg * 2.20462) / 5) * 5 : Math.round(kg / 2.5) * 2.5);
  const [anchors, setAnchors] = useState<Partial<Record<Anchor, string>>>(() =>
    Object.fromEntries(
      Object.entries(savedPrefs?.anchors_kg ?? {}).map(([k, kg]) => [k, String(toUnit(kg as number))]),
    ),
  );
  const [agreed, setAgreed] = useState(editing);

  function bodyFromForm(): Body {
    const w = toNumber(weight);
    const height =
      units === "lb"
        ? toNumber(heightFt) !== null
          ? ftInToCm(Number(heightFt), Number(heightIn) || 0)
          : null
        : toNumber(heightCm);
    return {
      age: toNumber(age),
      sex,
      height_cm: height,
      weight_kg: w === null ? null : units === "lb" ? lbToKg(w) : w,
    };
  }

  function finish(event: React.FormEvent) {
    event.preventDefault();
    // Keep the chosen split only if it still suits the number of days.
    const keepSplit = savedPrefs?.split && SPLITS_BY_ID[savedPrefs.split]?.daysPerWeek.includes(days) && savedPrefs.target === target;
    const prefs: Preferences = {
      goal,
      target,
      experience,
      days_per_week: days,
      session_minutes: minutes,
      avoid,
      units,
      split: keepSplit ? savedPrefs?.split : (splitForTarget(target, days, SPLITS_BY_ID) ?? undefined),
      rest_sound: savedPrefs?.rest_sound,
      focus,
      variety,
      excluded: savedPrefs?.excluded,
      pins: savedPrefs?.pins,
      anchors_kg: Object.fromEntries(
        Object.entries(anchors)
          .filter(([, v]) => v)
          .map(([k, v]) => [k, units === "lb" ? lbToKg(Number(v)) : Number(v)]),
      ) as Anchors,
    };
    saveProfile(bodyFromForm(), prefs);
    router.push(currentGym(state) ? "/dashboard" : "/gym");
  }

  const ageNumber = toNumber(age);
  const tooYoung = ageNumber !== null && ageNumber < 18;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div className="flex flex-col gap-3">
        <ol className="flex gap-2" aria-label="Setup progress">
          {[1, 2].map((n) => (
            <li
              key={n}
              className="h-1.5 flex-1 rounded-full"
              style={{ background: n <= step ? "var(--accent)" : "var(--steel-2)" }}
              aria-current={n === step ? "step" : undefined}
            >
              <span className="sr-only">Step {n} of 2</span>
            </li>
          ))}
        </ol>
        <h1 className="display">{step === 1 ? "About you" : "How you want to train"}</h1>
        <p className="lede">
          {step === 1
            ? "Used to estimate effort and calories. Everything here is optional except your age."
            : "Every workout is built around these. You can change them any time."}
        </p>
      </div>

      {step === 1 ? (
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!tooYoung) setStep(2);
          }}
        >
          <fieldset>
            <legend className="field-label">Units</legend>
            <div className="choices">
              {(["lb", "kg"] as Units[]).map((u) => (
                <label key={u} className="choice">
                  <input
                    type="radio"
                    name="units"
                    checked={units === u}
                    onChange={() => {
                      // Convert what was typed so switching units keeps the same values.
                      const w = toNumber(weight);
                      if (w !== null) setWeight(String(u === "lb" ? kgToLb(w) : Math.round(lbToKg(w))));
                      if (u === "kg" && toNumber(heightFt) !== null) {
                        setHeightCm(String(Math.round(ftInToCm(Number(heightFt), Number(heightIn) || 0))));
                      }
                      if (u === "lb" && toNumber(heightCm) !== null) {
                        const h = cmToFtIn(Number(heightCm));
                        setHeightFt(String(h.ft));
                        setHeightIn(String(h.in));
                      }
                      setUnits(u);
                    }}
                  />
                  <span>{u === "lb" ? "Pounds and feet" : "Kilograms and centimetres"}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="field-label" htmlFor="age">
                Age
              </label>
              <input
                id="age"
                className="input"
                inputMode="numeric"
                required
                value={age}
                onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="weight">
                Weight ({units})
              </label>
              <input
                id="weight"
                className="input"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
            </div>
            {units === "lb" ? (
              <div className="col-span-2 grid grid-cols-2 gap-4 sm:col-span-1">
                <div>
                  <label className="field-label" htmlFor="ft">
                    Height (ft)
                  </label>
                  <input
                    id="ft"
                    className="input"
                    inputMode="numeric"
                    value={heightFt}
                    onChange={(e) => setHeightFt(e.target.value.replace(/\D/g, "").slice(0, 1))}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="in">
                    (in)
                  </label>
                  <input
                    id="in"
                    className="input"
                    inputMode="numeric"
                    value={heightIn}
                    onChange={(e) => setHeightIn(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  />
                </div>
              </div>
            ) : (
              <div className="col-span-2 sm:col-span-1">
                <label className="field-label" htmlFor="cm">
                  Height (cm)
                </label>
                <input
                  id="cm"
                  className="input"
                  inputMode="numeric"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value.replace(/\D/g, "").slice(0, 3))}
                />
              </div>
            )}
            <fieldset className="col-span-2 sm:col-span-1">
              <legend className="field-label">Sex</legend>
              <div className="choices">
                {(
                  [
                    ["female", "Female"],
                    ["male", "Male"],
                    ["unspecified", "Skip"],
                  ] as const
                ).map(([id, label]) => (
                  <label key={id} className="choice">
                    <input type="radio" name="sex" checked={sex === id} onChange={() => setSex(id)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          {tooYoung && (
            <p className="well" role="alert">
              Plate Expectations is for people 18 and older for now.
            </p>
          )}

          <div className="flex justify-end">
            <button className="btn btn-go" disabled={tooYoung}>
              Next
            </button>
          </div>
        </form>
      ) : (
        <form className="flex flex-col gap-7" onSubmit={finish}>
          <fieldset>
            <legend className="field-label">What are you training for?</legend>
            <p className="muted small mb-3">
              Pick the closest. The names are reference points for a look or a way of training; elite physiques take
              years, and genetics play a big part.
            </p>
            {(["Look", "Perform", "Feel"] as const).map((group) => (
              <div key={group} className="mb-4">
                <p className="small mb-2 font-semibold">
                  {group === "Look" ? "Change how I look" : group === "Perform" ? "Perform better" : "Feel better"}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {TARGETS.filter((t) => t.group === group).map((t) => (
                    <label key={t.id} className="option">
                      <input type="radio" name="target" checked={target === t.id} onChange={() => chooseTarget(t.id)} />
                      <span className="option-body">
                        <span className="display block text-2xl">{t.name}</span>
                        <span className="muted small mt-1 block">{t.detail}</span>
                        {t.think && <span className="small mt-2 block">Think: {t.think}</span>}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>

          <fieldset>
            <legend className="field-label">Experience</legend>
            <div className="choices">
              {(
                [
                  [1, "New to lifting"],
                  [2, "A year or more"],
                  [3, "Several years"],
                ] as const
              ).map(([level, label]) => (
                <label key={level} className="choice">
                  <input
                    type="radio"
                    name="experience"
                    checked={experience === level}
                    onChange={() => setExperience(level)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="days">
                Days per week: <span className="num text-xl">{days}</span>
              </label>
              <input id="days" type="range" min={1} max={6} value={days} onChange={(e) => setDays(Number(e.target.value))} />
            </div>
            <div>
              <label className="field-label" htmlFor="minutes">
                Usual session: <span className="num text-xl">{minutes}</span> min
              </label>
              <input
                id="minutes"
                type="range"
                min={20}
                max={120}
                step={5}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
              />
            </div>
          </div>

          <fieldset>
            <legend className="field-label">Extra work for (optional, up to two)</legend>
            <div className="choices">
              {FOCUS_MUSCLES.map((m) => (
                <label key={m} className="choice">
                  <input
                    type="checkbox"
                    checked={focus.includes(m)}
                    disabled={!focus.includes(m) && focus.length >= 2}
                    onChange={(e) => setFocus(e.target.checked ? [...focus, m] : focus.filter((f) => f !== m))}
                  />
                  <span>{MUSCLE_NAME[m]}</span>
                </label>
              ))}
            </div>
            <p className="muted small mt-2">These get one more exercise on days that train them.</p>
          </fieldset>

          <fieldset>
            <legend className="field-label">Variety</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {VARIETY.map((v) => (
                <label key={v.id} className="option">
                  <input type="radio" name="variety" checked={variety === v.id} onChange={() => setVariety(v.id)} />
                  <span className="option-body">
                    <span className="block font-semibold">{v.name}</span>
                    <span className="muted small mt-1 block">{v.detail}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="field-label">Starting weights (optional)</legend>
            <p className="muted small mb-3">
              A weight you can lift for about 8 reps. Plate Expectations uses these to suggest weights for every exercise you
              haven&apos;t logged yet, then follows what you actually lift. Leave any you don&apos;t know; it estimates them.
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(ANCHOR_NAME) as Anchor[]).map((a) => {
                const estimate = toUnit(
                  resolveAnchors(undefined, { weight_kg: bodyFromForm().weight_kg, sex }, experience)[a],
                );
                return (
                  <div key={a}>
                    <label className="field-label" htmlFor={`anchor-${a}`}>
                      {ANCHOR_NAME[a]}
                    </label>
                    <select
                      id={`anchor-${a}`}
                      className="input"
                      value={anchors[a] ?? ""}
                      onChange={(e) => setAnchors({ ...anchors, [a]: e.target.value })}
                    >
                      <option value="">Not sure (about {estimate} {units})</option>
                      {ANCHOR_RANGE[units].map((v) => (
                        <option key={v} value={String(v)}>
                          {v} {units}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="field-label">Leave out</legend>
            <div className="choices">
              {AVOID.map((a) => (
                <label key={a.id} className="choice">
                  <input
                    type="checkbox"
                    checked={avoid.includes(a.id)}
                    onChange={(e) => setAvoid(e.target.checked ? [...avoid, a.id] : avoid.filter((t) => t !== a.id))}
                  />
                  <span>{a.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {!editing && (
            <label className="well flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                style={{ accentColor: "var(--accent)" }}
                required
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span className="small">
                I understand these workouts are general suggestions, not medical advice, and I
                train at my own risk. I&apos;ve read the{" "}
                <Link href="/legal" className="underline underline-offset-4" target="_blank">
                  health notice and privacy
                </Link>
                .
              </span>
            </label>
          )}

          <div className="flex justify-between gap-3">
            <button type="button" className="btn" onClick={() => setStep(1)}>
              Back
            </button>
            <button className="btn btn-go">{editing ? "Save" : "Choose my gym"}</button>
          </div>
        </form>
      )}

      {editing && <KeptAndHidden />}
      {editing && <BackupPanel />}
    </div>
  );
}

/** Exercises kept on a split day, and exercises never suggested, with a way to undo each. */
function KeptAndHidden() {
  const state = useStore();
  const prefs = state.prefs;
  if (!prefs) return null;
  const pins = Object.entries(prefs.pins ?? {}).flatMap(([key, ids]) => {
    const [splitId, day] = key.split(":");
    const dayName = SPLITS_BY_ID[splitId]?.days[Number(day)]?.name ?? "a day";
    return ids.map((id) => ({ key, id, label: `${EXERCISES_BY_ID[id]?.name ?? id} on ${dayName} days` }));
  });
  const excluded = prefs.excluded ?? [];
  if (!pins.length && !excluded.length) return null;
  return (
    <section className="panel flex flex-col gap-4">
      <h2 className="display">Your exercise choices</h2>
      {pins.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3>Kept every week</h3>
          <ul className="flex flex-col">
            {pins.map((p) => (
              <li key={p.key + p.id} className="flex items-center justify-between gap-3 border-b py-1.5 small" style={{ borderColor: "var(--edge)" }}>
                <span>{p.label}</span>
                <button
                  className="btn btn-sm"
                  onClick={() => updatePrefs({ pins: { ...prefs.pins, [p.key]: (prefs.pins?.[p.key] ?? []).filter((x) => x !== p.id) } })}
                >
                  Stop keeping
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {excluded.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3>Never suggested</h3>
          <ul className="flex flex-col">
            {excluded.map((id) => (
              <li key={id} className="flex items-center justify-between gap-3 border-b py-1.5 small" style={{ borderColor: "var(--edge)" }}>
                <span>{EXERCISES_BY_ID[id]?.name ?? id}</span>
                <button className="btn btn-sm" onClick={() => updatePrefs({ excluded: excluded.filter((x) => x !== id) })}>
                  Suggest again
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
