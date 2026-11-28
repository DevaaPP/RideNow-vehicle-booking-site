import { Check } from "lucide-react";

export const bookingSteps = ["Plan trip", "Review ride", "Confirmation"] as const;

/** Progress is informational; edit controls sit beside the content they affect. */
export function FlowSteps({ label, steps, current }: { label: string; steps: readonly string[]; current: number }) {
  return (
    <ol aria-label={label} className="grid grid-flow-col auto-cols-fr gap-2 sm:gap-3">
      {steps.map((name, index) => {
        const done = index + 1 < current;
        const active = index + 1 === current;
        return (
          <li key={name} aria-current={active ? "step" : undefined}
            className={`flex min-w-0 items-start gap-1.5 border-t-2 pt-2 text-xs leading-snug ${active ? "border-[var(--accent-ink)] font-semibold text-[var(--text-primary)]" : done ? "border-[var(--accent-ink)] text-[var(--text-secondary)]" : "border-[var(--border-default)] text-[var(--text-secondary)]"}`}>
            {done ? <Check size={14} className="shrink-0" aria-hidden="true" /> : <span className="shrink-0" aria-hidden="true">{index + 1}.</span>}
            <span className="min-w-0 [overflow-wrap:anywhere]">{name}{done && <span className="sr-only"> (completed)</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}
