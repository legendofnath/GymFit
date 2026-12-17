"use client";

import { useEffect, useRef, useState } from "react";
import { readErrors } from "@/lib/errors";
import { isStandalone } from "@/lib/device";
import { currentGym, useStore } from "@/lib/store";

const EMAIL = process.env.NEXT_PUBLIC_FEEDBACK_EMAIL ?? "";
// The old repo address keeps working after the repo is renamed, because GitHub redirects it.
const REPO = "https://github.com/legendofnath/GymFit/issues/new";
const VERSION = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);

/** A small link that opens a feedback form. The report includes device details and recent errors. */
export function FeedbackLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="underline underline-offset-4" onClick={() => setOpen(true)}>
        Send feedback
      </button>
      {open && <FeedbackSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const state = useStore();
  const [kind, setKind] = useState<"Problem" | "Idea" | "Other">("Problem");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const errors = readErrors().slice(0, 5);
  const details = [
    `Version: ${VERSION}`,
    `Page: ${typeof location !== "undefined" ? location.pathname : ""}`,
    `Device: ${typeof navigator !== "undefined" ? navigator.userAgent : ""}`,
    `Screen: ${typeof window !== "undefined" ? `${window.innerWidth}×${window.innerHeight}` : ""}, installed: ${isStandalone() ? "yes" : "no"}`,
    `Gym: ${currentGym(state)?.name ?? "none"}, workouts logged: ${state.log.length}`,
    errors.length ? `Recent errors:\n${errors.map((e) => `- ${new Date(e.at).toISOString()} ${e.page}: ${e.message}`).join("\n")}` : "Recent errors: none",
  ].join("\n");
  const subject = `Plate Expectations ${kind.toLowerCase()}: ${text.split("\n")[0].slice(0, 60) || "feedback"}`;
  const body = `${text}\n\n---\n${details}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="fb-title" className="sheet panel flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-b-none sm:rounded-b-[20px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="fb-title" className="display text-3xl">
            Send feedback
          </h2>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="choices" role="radiogroup" aria-label="Kind of feedback">
          {(["Problem", "Idea", "Other"] as const).map((k) => (
            <label key={k} className="choice">
              <input type="radio" name="fbkind" checked={kind === k} onChange={() => setKind(k)} />
              <span>{k}</span>
            </label>
          ))}
        </div>
        <div>
          <label className="field-label" htmlFor="fb-text">
            {kind === "Problem" ? "What happened, and what did you expect?" : kind === "Idea" ? "What would make Plate Expectations better for you?" : "What's on your mind?"}
          </label>
          <textarea id="fb-text" ref={ref} className="input min-h-32" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <details className="small">
          <summary className="cursor-pointer muted">What else is included</summary>
          <pre className="well mt-2 whitespace-pre-wrap break-words text-xs">{details}</pre>
        </details>
        <div className="flex flex-wrap gap-2">
          {EMAIL && (
            <a
              className="btn btn-go btn-sm"
              href={`mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
              aria-disabled={!text.trim()}
            >
              Email it
            </a>
          )}
          <a
            className={`btn btn-sm ${EMAIL ? "" : "btn-go"}`}
            href={`${REPO}?title=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
            target="_blank"
            rel="noreferrer"
          >
            Post on GitHub
          </a>
          <button
            className="btn btn-sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${subject}\n\n${body}`);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Copied" : "Copy to send yourself"}
          </button>
        </div>
      </div>
    </div>
  );
}
