"use client";

import { useId, useState } from "react";
import { Sun, Moon, Laptop, ChevronDown, Check, X } from "lucide-react";
import { useTheme, type Theme } from "@/context/ThemeContext";
import AccessibleDialog from "./AccessibleDialog";

const options = [
  { id: "system", label: "Auto (Device)", icon: Laptop },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
] satisfies { id: Theme; label: string; icon: typeof Sun }[];

export default function ThemeToggle({
  variant = "pill", className = "",
}: { variant?: "pill" | "footer" | "icon"; className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const current = options.find((option) => option.id === theme) ?? options[0];
  const CurrentIcon = resolvedTheme === "dark" ? Moon : Sun;

  if (variant === "footer") {
    return (
      <div role="group" aria-label="Appearance" className={`inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[#607f90] bg-[#101c2f] p-1 ${className}`}>
        {options.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={id === theme} onClick={() => setTheme(id)}
            className="flex min-h-8 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-[#e8f2ef] hover:bg-[#263d54] aria-pressed:bg-[#365671]">
            <Icon size={13} aria-hidden="true" /><span>{label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className={className}>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-interactive)] bg-[var(--surface-raised)] px-3 text-sm font-semibold hover:bg-[var(--surface-subtle)]">
        <CurrentIcon size={15} aria-hidden="true" />
        <span>{current.label}</span><span className="sr-only">, change appearance</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <AccessibleDialog labelledBy={titleId} onClose={() => setOpen(false)}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-xl border border-[var(--border-interactive)] bg-[var(--surface-raised)] p-4 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/70">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} data-dialog-heading tabIndex={-1} className="text-lg font-bold">Choose appearance</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close appearance settings"
              className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-[var(--surface-subtle)]">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-2 grid gap-2">
            {options.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={id === theme}
                onClick={() => { setTheme(id); setOpen(false); }}
                className="flex min-h-11 items-center gap-2 rounded-md border border-[var(--border-interactive)] px-3 py-2 text-left text-sm hover:bg-[var(--surface-subtle)] aria-pressed:bg-[var(--surface-subtle)]">
                <Icon size={16} aria-hidden="true" /><span className="flex-1 font-semibold">{label}</span>
                {id === theme && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </AccessibleDialog>
      )}
    </div>
  );
}
