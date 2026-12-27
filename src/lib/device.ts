"use client";

/**
 * Things that depend on the phone: whether the app is installed to the home
 * screen, keeping saved data from being cleared, and the service worker that
 * lets the app open without signal.
 */

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Chrome on iPhone or iPad. */
export function isIOSChrome(): boolean {
  return typeof navigator !== "undefined" && /CriOS/.test(navigator.userAgent);
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Ask the browser not to clear saved data when space runs low. Returns whether it agreed. */
export async function askPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (location.hostname === "localhost" && process.env.NODE_ENV !== "production") return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // Offline support is a bonus; the app works without it.
  });
}
