"use client";

/**
 * Rest-over alert and keeping the screen on during a workout.
 *
 * iPhones ignore vibration requests from websites, so the alert is a short
 * sound. Browsers only allow sound after the person has tapped something, so
 * the audio is unlocked on the first Log tap. The screen is kept awake while a
 * workout is running, because a locked phone pauses the page and the timer.
 */

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

let ctx: AudioContext | null = null;

/** Call from a tap (for example Log) so later sounds are allowed. */
export function unlockSound() {
  try {
    const nav = navigator as AudioSessionNavigator;
    // Short sounds that briefly lower music instead of stopping it, where supported.
    if (nav.audioSession) nav.audioSession.type = "transient";
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    // No sound available; the on-screen alert still shows.
  }
}

/** Three short rising beeps, about one second in all. */
export function playRestOver() {
  try {
    if (!ctx) unlockSound();
    if (!ctx) return;
    const start = ctx.currentTime + 0.02;
    [0, 0.28, 0.56].forEach((offset, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = 880 + i * 220;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.35, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.2);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(start + offset);
      osc.stop(start + offset + 0.22);
    });
  } catch {
    // Ignore.
  }
  navigator.vibrate?.([200, 100, 200]);
}

type WakeLockSentinel = { release: () => Promise<void>; released: boolean };
let lock: WakeLockSentinel | null = null;

/** Keep the screen on. Safe to call repeatedly; does nothing where unsupported. */
export async function keepScreenOn() {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinel> } }).wakeLock;
    if (!wl || (lock && !lock.released) || document.visibilityState !== "visible") return;
    lock = await wl.request("screen");
  } catch {
    // Not allowed right now (low battery mode, or not supported).
  }
}

export async function letScreenSleep() {
  try {
    await lock?.release();
  } catch {
    // Ignore.
  }
  lock = null;
}
