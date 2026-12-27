"use client";

import { useEffect, useState } from "react";
import { askPersistentStorage, isIOS, isIOSChrome, isStandalone, registerServiceWorker } from "@/lib/device";
import { watchErrors } from "@/lib/errors";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "gymfit.installCard.dismissed";

/** Registers offline support once, and asks to keep saved data. Renders nothing. */
export function DeviceSetup() {
  useEffect(() => {
    watchErrors();
    registerServiceWorker();
    void askPersistentStorage();
  }, []);
  return null;
}

/**
 * Explains why to install Plate Expectations to the home screen and how. On iPhone, data in
 * a Safari tab can be cleared after a week without a visit; an installed app keeps it.
 */
export function InstallCard() {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(true);
  const [ios, setIos] = useState(false);
  const [iosChrome, setIosChrome] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // Ignore.
    }
    // Reading the device happens after mount, so the first paint matches the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIos(isIOS());
    setIosChrome(isIOSChrome());
    setHidden(dismissed || isStandalone());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore.
    }
    setHidden(true);
  }

  return (
    <section className="panel flex flex-col gap-3" aria-labelledby="install-title" style={{ outline: "1.5px solid var(--plate-blue)" }}>
      <h2 id="install-title" className="text-lg font-semibold">
        Add Plate Expectations to your home screen
      </h2>
      <p className="small">
        It opens like an app, works with no signal in the gym, and keeps your workouts safe.
        {ios && " On iPhone, a website you don't open for a week can have its saved data cleared; the home screen app doesn't."}
      </p>
      {iosChrome ? (
        <ol className="small flex list-decimal flex-col gap-1 pl-5">
          <li>Tap the Share button in Chrome&apos;s address bar (the square with an arrow, top right).</li>
          <li>Scroll down and tap Add to Home Screen. If you don&apos;t see it, tap Edit Actions to add it.</li>
          <li>Tap Add, then open the app from your home screen from now on.</li>
        </ol>
      ) : ios ? (
        <ol className="small flex list-decimal flex-col gap-1 pl-5">
          <li>Tap the Share button at the bottom of Safari (the square with an arrow).</li>
          <li>Scroll down and tap Add to Home Screen.</li>
          <li>Tap Add, then open Plate Expectations from your home screen from now on.</li>
        </ol>
      ) : deferred ? null : (
        <p className="small muted">In Chrome, open the menu (three dots) and tap Install app or Add to Home screen.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {deferred && (
          <button
            className="btn btn-go btn-sm"
            onClick={async () => {
              await deferred.prompt();
              await deferred.userChoice;
              setDeferred(null);
              setHidden(isStandalone());
            }}
          >
            Install Plate Expectations
          </button>
        )}
        <button className="btn btn-sm" onClick={dismiss}>
          Not now
        </button>
      </div>
    </section>
  );
}
