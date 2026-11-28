import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** Native disclosure keeps optional choices keyboard-operable and preserves their inputs. */
export function OptionalDetails({ title, description, children, initiallyOpen, appearance }: {
  title: string;
  description?: string;
  children: ReactNode;
  initiallyOpen?: boolean;
  appearance?: "quiet";
}) {
  return (
    <details open={initiallyOpen || undefined} className={appearance === "quiet" ? "group rounded-2xl bg-[var(--surface-subtle)]" : "group rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-raised)]"}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-[10px] px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-[var(--surface-subtle)] [&::-webkit-details-marker]:hidden">
        <span>
          {title}
          {description && <span className="mt-0.5 block text-xs font-normal leading-snug text-[var(--text-secondary)]">{description}</span>}
        </span>
        <ChevronDown size={17} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 px-3.5 pb-3.5 pt-1.5">{children}</div>
    </details>
  );
}
