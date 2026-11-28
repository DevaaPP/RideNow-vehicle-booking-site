"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ShieldAlert } from "lucide-react";
import AccessibleDialog from "@/shared/components/AccessibleDialog";

const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-[8px] bg-[var(--action-bg)] px-4 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-[8px] border border-[var(--border-interactive)] px-4 text-sm font-semibold";

export default function TripIssueReport({ bookingId, triggerClassName }: { bookingId: string; triggerClassName?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const receipt = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (reference) receipt.current?.focus();
  }, [reference]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!type || !notes.trim() || pending.current) return;
    pending.current = true;
    const request = new AbortController();
    controller.current = request;
    const timeout = setTimeout(() => request.abort(), 12_000);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/safety/incident", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({ bookingId, type, description: notes.trim() }),
      });
      const data = await response.json();
      if (!response.ok || data.success !== true || typeof data.incidentId !== "string" || !data.incidentId) {
        throw new Error("Unconfirmed");
      }
      setReference(data.incidentId);
      setNotes("");
      setType("");
    } catch {
      setError("We couldn’t confirm the report was saved. Your details are still here if you need to try again.");
    } finally {
      clearTimeout(timeout);
      pending.current = false;
      setBusy(false);
      controller.current = null;
    }
  }

  function close() {
    if (pending.current) return;
    setError("");
    setReference("");
    setOpen(false);
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className={triggerClassName ?? secondary}>
      <ShieldAlert size={16} aria-hidden="true" /> Report a trip issue
    </button>
    {open && <AccessibleDialog labelledBy={`${id}-title`} onClose={close}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-xl border border-[var(--border-interactive)] bg-[var(--surface-raised)] p-4 text-left text-[var(--text-primary)] shadow-xl backdrop:bg-black/70 sm:p-6">
      <h2 data-dialog-heading id={`${id}-title`} tabIndex={-1} className="text-xl font-semibold">Report a trip issue</h2>
      {reference ? (
        <div className="mt-4 space-y-3">
          <h3 ref={receipt} tabIndex={-1} className="text-base font-semibold">Report recorded</h3>
          <p className="text-sm text-[var(--text-secondary)]">Keep this reference for your records.</p>
          <p className="break-all rounded-[8px] bg-[var(--surface-subtle)] p-3 text-sm"><strong>Reference:</strong> {reference}</p>
          <button type="button" onClick={close} className={primary}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Use this form for a lost item, fare issue, or safety concern. For immediate help, <a href="tel:112" className="font-semibold underline underline-offset-4">call 112</a>.
          </p>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-category`} className="block text-sm font-semibold">What happened?</label>
            <select id={`${id}-category`} value={type} disabled={busy} required onChange={(e) => setType(e.target.value)}
              className="min-h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--surface-raised)] px-3 text-sm">
              <option value="">Choose an issue</option>
              <option value="other">Lost item or another issue</option>
              <option value="overcharging">Fare or cash payment issue</option>
              <option value="driver_misbehavior">Driver conduct</option>
              <option value="accident">Accident or unsafe driving</option>
              <option value="route_deviation">Unexpected route change</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-notes`} className="block text-sm font-semibold">Describe the issue</label>
            <textarea id={`${id}-notes`} value={notes} readOnly={busy} onChange={(e) => setNotes(e.target.value)} required maxLength={1500} rows={4}
              className="w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--surface-raised)] p-3 text-sm"/>
          </div>
          {error && <p role="alert" className="rounded-[8px] bg-[var(--surface-subtle)] p-3 text-sm font-semibold">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className={secondary}>Cancel</button>
            <button type="submit" disabled={busy || !type || !notes.trim()} className={primary}>
              {busy ? "Submitting…" : error ? "Try again" : "Submit report"}
            </button>
          </div>
          <p role="status" className="sr-only">{busy ? "Submitting report" : ""}</p>
        </form>
      )}
    </AccessibleDialog>}
  </>;
}
