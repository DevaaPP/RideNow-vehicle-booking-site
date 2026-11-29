"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./cookie-consent.module.css";

const STORAGE_KEY = "ridenow_cookie_consent_v1";
const button = "min-h-11 min-w-11 rounded-md border border-[var(--border-interactive)] px-3 py-2 text-sm font-semibold hover:bg-[var(--surface-subtle)]";
const mobileTaskRoute = /^\/(?:book(?:\/|$)|checkout(?:\/|$)|(?:ride|track|video-kyc|admin)(?:\/|$)|partner\/(?:active-ride|onboard)(?:\/|$))/;

function subscribeToConsent(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  }
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function needsConsent() {
  try {
    return localStorage.getItem(STORAGE_KEY) === null;
  } catch {
    // Still offer the choice during this visit when persistent storage is unavailable.
    return true;
  }
}

export default function CookieConsent() {
  const choices = useId();
  const preferencePanel = useId();
  const pathname = usePathname();
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useSyncExternalStore(subscribeToConsent, needsConsent, () => false);
  const [panelExpanded, setPanelExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [occludedPath, setOccludedPath] = useState<string | null>(null);
  const [customize, setCustomize] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const deferOnMobile = Boolean(pathname && mobileTaskRoute.test(pathname));

  useEffect(() => {
    if (!pending || dismissed || !pathname || deferOnMobile || occludedPath === pathname) return;
    function protectKeyboardFocus(event: FocusEvent) {
      const target = event.target;
      const popup = panel.current;
      if (!(target instanceof HTMLElement) || !popup || popup.contains(target) ||
          !target.matches(":focus-visible") || getComputedStyle(popup).position !== "fixed") return;
      const a = target.getBoundingClientRect();
      const b = popup.getBoundingClientRect();
      if (a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left) {
        // Leave focus where the user put it; a non-essential prompt must not cover it.
        setOccludedPath(pathname);
      }
    }
    document.addEventListener("focusin", protectKeyboardFocus);
    return () => document.removeEventListener("focusin", protectKeyboardFocus);
  }, [pending, dismissed, pathname, deferOnMobile, occludedPath]);

  function openCompactPreferences() {
    setPanelExpanded(true);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }

  function dismiss() {
    const popup = panel.current;
    if (popup?.contains(document.activeElement)) {
      const recoveryTarget = getComputedStyle(popup).position === "fixed" ? "#main-content" : ".jaatri-skip-link";
      document.querySelector<HTMLElement>(recoveryTarget)?.focus({ preventScroll: true });
    }
    setDismissed(true);
  }

  function save(nextAnalytics: boolean, nextMarketing: boolean) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        necessary: true, analytics: nextAnalytics, marketing: nextMarketing, timestamp: Date.now(),
      }));
    } catch {}
    dismiss();
  }

  if (!pending || dismissed) return null;
  return (
    <section
      ref={panel}
      aria-label="Cookie preferences"
      className={`${styles.popup} ${panelExpanded ? styles.expanded : ""} fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-[39] mx-auto max-h-[60dvh] max-w-sm overflow-y-auto overscroll-contain rounded-xl border border-[var(--border-interactive)] bg-[var(--surface-raised)] p-3 text-[var(--text-primary)] shadow-lg md:relative md:inset-auto md:z-20 md:mb-3 md:mt-[6.5rem] md:max-h-none md:w-[calc(100%-1.5rem)] md:max-w-[70rem] md:overflow-visible md:p-4 md:shadow-none ${deferOnMobile || occludedPath === pathname ? "max-md:hidden" : ""}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && getComputedStyle(event.currentTarget).position === "fixed") {
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <div className={styles.compact}>
        <h2 className="min-w-0 font-bold">Cookies</h2>
        <button type="button" className={button} aria-label="Cookie options" aria-expanded={panelExpanded} aria-controls={preferencePanel} onClick={openCompactPreferences}>Options</button>
        <button type="button" className="min-h-11 min-w-11 rounded-md px-2 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]" onClick={dismiss}>Not now</button>
      </div>
      <div id={preferencePanel} className={styles.preferences}>
        <div className="md:flex md:flex-wrap md:items-start md:justify-between md:gap-3">
          <div className="max-w-prose">
            <div className="flex items-center justify-between gap-2 md:block">
              <h2 ref={heading} tabIndex={-1} className="font-bold">Cookie preferences</h2>
              <button type="button" className="min-h-11 shrink-0 rounded-md px-2 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] md:hidden" onClick={dismiss}>Not now</button>
            </div>
            <p className="text-sm text-[var(--text-secondary)] md:mt-1">
              <span className="md:hidden">Essential cookies keep booking and sign-in working. Optional cookies are off by default.</span>
              <span className="hidden md:inline">Essential storage keeps booking and sign-in working. Optional storage helps measure performance and remember preferences.{" "}</span>
              <Link href="/privacy" className="hidden min-h-6 items-center underline underline-offset-2 md:inline-flex">Privacy policy</Link>
            </p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 md:mt-0 md:flex md:flex-wrap md:items-center">
            <button type="button" className={button} onClick={() => save(false, false)}>Essential only</button>
            <button type="button" className={button} onClick={() => save(true, true)}>Accept all</button>
            <button type="button" className={button} aria-expanded={customize} aria-controls={choices} onClick={() => setCustomize((value) => !value)}>Customize settings</button>
            <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-center text-sm underline underline-offset-2 md:hidden">Privacy policy</Link>
          </div>
        </div>
        <div id={choices} hidden={!customize} className="mt-4 border-t border-[var(--border-default)] pt-3">
          <fieldset>
            <legend className="text-sm font-semibold">Optional cookies and storage</legend>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} className="size-5 shrink-0" />
              Performance and telemetry
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={marketing} onChange={(event) => setMarketing(event.target.checked)} className="size-5 shrink-0" />
              Personalization and saved places
            </label>
          </fieldset>
          <button type="button" className={button} onClick={() => save(analytics, marketing)}>Save choice</button>
        </div>
      </div>
    </section>
  );
}
