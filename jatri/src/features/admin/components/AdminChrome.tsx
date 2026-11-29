"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminTools } from "./AdminShortcuts";
import { ArrowLeft, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { useSignOut } from "@/shared/hooks/useSignOut";
import styles from "./admin-ui.module.css";

const reviewOutcomeKey = "jaatri-admin-review-outcome";
const reviewOutcomes = {
  "vendor-approved": "Vendor approved.",
  "vendor-rejected": "Vendor rejected.",
  "vehicle-approved": "Vehicle approved.",
  "vehicle-rejected": "Vehicle rejected.",
} as const;

export function recordAdminReviewOutcome(outcome: keyof typeof reviewOutcomes) {
  try { sessionStorage.setItem(reviewOutcomeKey, outcome); } catch { /* Navigation must still work. */ }
}

export function consumeAdminReviewOutcome() {
  try {
    const value = sessionStorage.getItem(reviewOutcomeKey);
    if (!value) return "";
    sessionStorage.removeItem(reviewOutcomeKey);
    return Object.hasOwn(reviewOutcomes, value) ? reviewOutcomes[value as keyof typeof reviewOutcomes] : "";
  } catch { return ""; }
}

export default function AdminChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isSigningOut, signOutError, handleSignOut } = useSignOut();
  const nav = [{ key: "dashboard", title: "Overview" }, ...adminTools];
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/admin/dashboard" className={styles.brand}>
            <span className={styles.brandGlyph} lang="as" aria-hidden="true">য</span>
            <span className={styles.brandText}>
              Jaatri <small>Operations</small>
            </span>
          </Link>
          <button type="button" className={styles.button} onClick={handleSignOut} disabled={isSigningOut}>
            <LogOut size={15} aria-hidden="true" /> {isSigningOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
        {signOutError && <p role="alert">{signOutError}</p>}
        <nav className={styles.adminNav} aria-label="Admin sections">
          {nav.map(({ key, title }) => {
            const href = `/admin/${key}`;
            return <Link key={key} href={href} aria-current={pathname === href ? "page" : undefined}>{title}</Link>;
          })}
        </nav>
      </header>
      {children}
    </div>
  );
}

export function ReviewIntro({
  eyebrow, title, detail, status,
}: { eyebrow: string; title: string; detail?: string; status?: ReactNode }) {
  return (
    <div className={styles.reviewIntro}>
      <Link href="/admin/dashboard" className={`${styles.reviewBack} ${styles.button}`}>
        <ArrowLeft size={15} aria-hidden="true" /> Review desk
      </Link>
      <div>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.reviewTitle}>{title}</h1>
        {detail && <p className={styles.reviewMeta}>{detail}</p>}
      </div>
      {status}
    </div>
  );
}
