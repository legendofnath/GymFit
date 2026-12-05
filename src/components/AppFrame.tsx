"use client";

import { DeviceSetup } from "./DeviceSetup";
import { FeedbackLink } from "./Feedback";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { currentGym, useStore } from "@/lib/store";

const LINKS = [
  { href: "/dashboard", label: "Workout" },
  { href: "/history", label: "History" },
  { href: "/equipment", label: "Equipment" },
  { href: "/learn", label: "Learn" },
  { href: "/gym", label: "Gym" },
  { href: "/setup", label: "Profile" },
];
/** The bottom bar on phones holds the four everyday screens; the rest sit in the top bar. */
const PHONE_BOTTOM = LINKS.slice(0, 4);
const PHONE_TOP = LINKS.slice(4);

export function Logo() {
  return (
    <span className="display text-3xl">
      Gym<span style={{ color: "var(--plate-yellow)" }}>Fit</span>
    </span>
  );
}

/** Top bar once setup is done; the setup flow shows only the logo. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const state = useStore();
  const ready = state.hydrated && state.body && state.prefs && currentGym(state);
  const showNav = ready && pathname !== "/";

  return (
    <>
      <DeviceSetup />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 pt-4">
        <Link href={ready ? "/dashboard" : "/"} className="shrink-0">
          <Logo />
        </Link>
        {showNav && (
          <nav aria-label="Account" className="sm:hidden">
            <ul className="flex gap-1">
              {PHONE_TOP.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="nav-link" aria-current={pathname === link.href ? "page" : undefined}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {showNav && (
          <nav aria-label="Main" className="hidden sm:block">
            <ul className="flex gap-1">
              {LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="nav-link"
                    aria-current={pathname === link.href ? "page" : undefined}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <main className={`mx-auto w-full max-w-6xl flex-1 px-5 pt-6 ${showNav ? "pb-28 sm:pb-12" : "pb-12"}`}>
        {children}
        <footer className="muted mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t pt-4 text-sm" style={{ borderColor: "var(--edge)" }}>
          <FeedbackLink />
          <Link href="/legal" className="underline underline-offset-4">
            Health notice and privacy
          </Link>
          <Link href="/workouts" className="underline underline-offset-4">
            My workouts
          </Link>
          <Link href="/week" className="underline underline-offset-4">
            Week plan
          </Link>
        </footer>
      </main>

      {showNav && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 border-t sm:hidden"
          style={{ background: "var(--iron)", borderColor: "var(--edge)" }}
        >
          <ul className="flex justify-around px-1 py-2">
            {PHONE_BOTTOM.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="nav-link"
                  aria-current={pathname === link.href ? "page" : undefined}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
