"use client";

import { useRef, useState } from "react";
import { exportBackup, markBackedUp, readBackup, restoreBackup } from "@/lib/data";
import { useStore } from "@/lib/store";

type Pending = Extract<ReturnType<typeof readBackup>, { ok: true }>;

/** Save everything to a file, or restore from one. Protects history until accounts exist. */
export function BackupPanel() {
  const state = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  function download() {
    const { filename, text } = exportBackup(state, Date.now());
    markBackedUp(Date.now());
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    setMessage(`Saved ${filename} with ${state.log.length} ${state.log.length === 1 ? "workout" : "workouts"}.`);
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    setPending(null);
    const result = readBackup(await file.text());
    if (!result.ok) setMessage(result.message);
    else {
      setMessage(null);
      setPending(result);
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <section className="panel flex flex-col gap-4" aria-labelledby="backup-title">
      <div>
        <h2 id="backup-title" className="display">
          Backup
        </h2>
        <p className="muted small mt-1">
          Your workouts are saved only in this browser. Save a backup file now and then, and keep it somewhere safe. You
          can restore it here or on another device.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={download}>
          Save backup file
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          Restore from file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Choose a Plate Expectations backup file"
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </div>
      {message && (
        <p className="well small" role="status">
          {message}
        </p>
      )}
      {pending && (
        <div className="well flex flex-col gap-3" role="alert">
          <p className="small">
            This backup has {pending.workouts} {pending.workouts === 1 ? "workout" : "workouts"}. Restoring replaces
            everything on this device, including your {state.log.length} current{" "}
            {state.log.length === 1 ? "workout" : "workouts"}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              className="btn btn-sm"
              style={{ borderColor: "var(--plate-red)", color: "var(--plate-red)" }}
              onClick={() => {
                restoreBackup(pending.data);
                setMessage(`Restored ${pending.workouts} ${pending.workouts === 1 ? "workout" : "workouts"}.`);
                setPending(null);
              }}
            >
              Replace with backup
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
