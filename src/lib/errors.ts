"use client";

/** The last few app errors, kept on this device so a feedback report can include them. */

const KEY = "gymfit.errors";
const MAX = 10;

export interface LoggedError {
  at: number;
  message: string;
  page: string;
}

export function readErrors(): LoggedError[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as LoggedError[];
  } catch {
    return [];
  }
}

function record(message: string) {
  try {
    const list = [{ at: Date.now(), message: message.slice(0, 300), page: location.pathname }, ...readErrors()].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Ignore.
  }
}

let started = false;

/** Start recording uncaught errors. Safe to call more than once. */
export function watchErrors() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("error", (e) => record(e.message || String(e.error)));
  window.addEventListener("unhandledrejection", (e) => record(`Unhandled: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`));
}
