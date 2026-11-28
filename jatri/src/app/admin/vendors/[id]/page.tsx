"use client";

import { ReviewIntro, recordAdminReviewOutcome } from "@/features/admin/components/AdminChrome";
import AdminDecisionDialog from "@/features/admin/components/AdminDecisionDialog";
import ui from "@/features/admin/components/admin-ui.module.css";
import {
  CheckCircle,
  Clock,
  XCircle,
  Car,
  FileText,
  Landmark,
  ShieldCheck,
  Video,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import axios from "axios";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type VerificationDecision =
  | { kind: "woman"; action: "approve" | "reject" | "revoke"; label: string; notes: string }
  | { kind: "pillar"; action: "verified" | "rejected"; label: string; pillar: string };
const checklist = [
  { key: "identity", label: "1. Digital Identity (Aadhaar/PAN)" },
  { key: "drivingLicense", label: "2. Driving Licence (DL Class)" },
  { key: "face", label: "3. Face Match & Video KYC" },
  { key: "background", label: "4. Criminal & Police Clearance" },
  { key: "address", label: "5. Address & Domicile" },
  { key: "bank", label: "6. Bank Account & UPI Binding" },
  { key: "vehicle", label: "7. Vehicle Compliance (RC/Ins/PUC)" },
] as const;
const verificationLabels = { approve: "Approve", reject: "Reject", revoke: "Revoke", verified: "Verify", rejected: "Reject" } as const;

function actionError(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) return error.response?.data?.message || fallback;
  return error instanceof Error ? error.message || fallback : fallback;
}

/* ================= PAGE ================= */

export default function AdminVendorReviewPage() {
  const { id } = useParams();
  const router = useRouter();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [decisionError, setDecisionError] = useState("");
  const [verification, setVerification] = useState<VerificationDecision | null>(null);
  const [verificationNotice, setVerificationNotice] = useState("");
  const [callPending, setCallPending] = useState(false);
  const [callError, setCallError] = useState("");

  const [showApprove, setShowApprove] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`/api/admin/vendors/${id}`, { signal: controller.signal })
      .then((response) => { if (!controller.signal.aborted) setData(response.data.vendor); })
      .catch(() => { if (!controller.signal.aborted) setData(null); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, attempt]);

  const decideVendor = async (action: "approve" | "reject") => {
    if (actionLoading || (action === "reject" && !rejectReason.trim())) return;
    setActionLoading(true);
    setDecisionError("");
    try {
      const res = await axios.post(`/api/admin/vendors/${id}/${action}`, action === "reject" ? { reason: rejectReason } : undefined);
      if (!res.data.success) throw new Error(res.data.message || "Couldn’t save the vendor decision. Try again.");
      recordAdminReviewOutcome(action === "approve" ? "vendor-approved" : "vendor-rejected");
      setShowApprove(false);
      setShowReject(false);
      router.push("/admin/dashboard");
    } catch (error) {
      setDecisionError(actionError(error, "Couldn’t save the vendor decision. Try again."));
    } finally {
      setActionLoading(false);
    }
  };

  function confirmVerification(next: VerificationDecision) {
    setDecisionError("");
    setVerification(next);
  }

  async function saveVerification() {
    if (!verification || actionLoading) return;
    setActionLoading(true);
    setDecisionError("");
    setVerificationNotice("");
    try {
      if (verification.kind === "woman") {
        const res = await axios.post(`/api/admin/drivers/${id}/verify-woman`, { action: verification.action, notes: verification.notes });
        if (!res.data?.success) throw new Error(res.data?.message || "Couldn’t update the woman driver status. Try again.");
        setData((previous: any) => ({ ...previous, safetyMatching: res.data.safetyMatching }));
        setVerificationNotice("Woman driver status updated.");
      } else {
        const res = await axios.post(`/api/admin/vendors/${id}/verify-pillar`, { pillar: verification.pillar, status: verification.action });
        if (!res.data.success) throw new Error(res.data?.message || "Couldn’t update the checklist. Try again.");
        setData((previous: any) => ({
          ...previous,
          driverVerificationStatus: res.data.driverVerificationStatus,
          vendorStatus: res.data.vendorStatus,
        }));
        setVerificationNotice(`Checklist updated: ${verification.label} marked ${verification.action}.`);
      }
      setVerification(null);
    } catch (error) {
      setDecisionError(actionError(error, "Couldn’t save this verification decision. Try again."));
    } finally {
      setActionLoading(false);
    }
  }

  async function startCall() {
    if (callPending) return;
    setCallPending(true);
    setCallError("");
    try {
      const res = await axios.patch(`/api/admin/vendors/video-kyc/start/${id}`);
      if (!res.data?.roomId) throw new Error("A verification room wasn’t created. Try again.");
      router.push(`/video-kyc/${res.data.roomId}`);
    } catch (error) {
      setCallError(actionError(error, "Couldn’t start the verification call. Try again."));
    } finally {
      setCallPending(false);
    }
  }

  if (loading)
    return (
      <main id="admin-content" tabIndex={-1} className={ui.content}><p role="status">
        Loading vendor review…
      </p></main>
    );

  if (!data) return (
    <main id="admin-content" tabIndex={-1} className={ui.content}>
      <ReviewIntro eyebrow="Vendor review" title="Review unavailable" />
      <div className={ui.actionRow}>
        <p className={ui.secondary} role="alert">This vendor record couldn’t be loaded.</p>
        <button type="button" className={ui.button} onClick={() => { setLoading(true); setAttempt((n) => n + 1); }}>Retry loading review</button>
      </div>
    </main>
  );

  const reviewedItems = checklist.filter(({ key }) => ["verified", "rejected"].includes(data.driverVerificationStatus?.[key])).length;
  return (
    <main id="admin-content" tabIndex={-1}>
      <ReviewIntro eyebrow="Vendor application" title={data.name || "Vendor review"} detail={data.email}
        status={<StatusBadge status={data.vendorStatus} />} />

      {/* ================= MAIN ================= */}
      <div className={`${ui.reviewWrap} grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 lg:gap-5`}>

        {/* LEFT SIDE */}
        <div className="min-w-0 space-y-4">
          <div role="status" className={verificationNotice ? ui.completion : "sr-only"}>{verificationNotice}</div>

          <AnimatedCard title="Vehicle compliance" icon={<Car size={18} />}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoRow label="Vehicle Type" value={data.vehicle?.type} />
              <InfoRow label="Model" value={data.vehicle?.model} />
              <InfoRow label="Registration Plate" value={data.vehicle?.number || data.documents?.rcNumber} />
              <InfoRow label="Driving Licence No." value={data.documents?.licenseNumber || "—"} />
              <InfoRow label="Insurance Policy No." value={data.documents?.insurancePolicyNumber || "—"} />
              <InfoRow
                label="Insurance Expiry"
                value={data.documents?.insuranceExpiry ? new Date(data.documents.insuranceExpiry).toLocaleDateString() : "—"}
              />
            </div>
          </AnimatedCard>

          <AnimatedCard title="Compliance Documents" icon={<FileText size={18} />}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-6">
              <DocPreview label="Aadhaar / Identity Proof" url={data.documents?.aadhaarUrl} />
              <DocPreview label="Driving License" url={data.documents?.licenseUrl} />
              <DocPreview label="Vehicle RC" url={data.documents?.rcUrl} />
              <DocPreview label="Commercial Insurance" url={data.documents?.insuranceUrl} />
              <DocPreview label="PUC Certificate" url={data.documents?.pucUrl} />
              <DocPreview label="Fitness / Commercial Permit" url={data.documents?.fitnessUrl || data.documents?.permitUrl} />
            </div>
          </AnimatedCard>

          {/* WOMEN'S SAFETY DRIVER VERIFICATION ENGINE */}
          <AnimatedCard title="Women's Safety Driver Verification" icon={<ShieldCheck size={18} aria-hidden="true" />}>
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Declared Driver Category</p>
                  <p className="text-[11px] text-[var(--admin-muted)] capitalize">
                    {data.safetyMatching?.driverCategory === "woman" ? "Female Driver (Woman)" : "Standard / Not Specified"}
                  </p>
                </div>
                <span className={`inline-block text-xs capitalize font-semibold px-2 py-1 rounded-md border ${
                  data.safetyMatching?.driverVerificationStatus === "verified"
                    ? ui.tonePositive
                    : data.safetyMatching?.driverVerificationStatus === "pending"
                    ? ui.toneWarning
                    : data.safetyMatching?.driverVerificationStatus === "rejected"
                    ? ui.toneDanger
                    : "bg-[var(--admin-subtle)] text-[var(--admin-muted)] border border-[var(--admin-rule)]"
                }`}>
                  {(data.safetyMatching?.driverVerificationStatus || "Not submitted").replaceAll("_", " ")}
                </span>
              </div>

              {data.safetyMatching?.verifiedAt && (
                <p className="text-[11px] text-[var(--admin-muted)]">
                  Verified On: {new Date(data.safetyMatching.verifiedAt).toLocaleDateString()}
                </p>
              )}
              {data.safetyMatching?.verificationNotes && (
                <p className="text-[11px] text-[var(--admin-muted)] italic bg-[var(--admin-subtle)] p-2 rounded-lg border border-[var(--admin-rule)]">
                  Notes: {data.safetyMatching.verificationNotes}
                </p>
              )}

              <div className="pt-2 border-t border-[var(--admin-rule)] flex flex-wrap items-center gap-2">
                {data.safetyMatching?.driverVerificationStatus !== "verified" ? (
                  <button
                    type="button"
                    onClick={() => confirmVerification({ kind: "woman", action: "approve", label: "woman driver status", notes: "Approved after document & video KYC review" })}
                    disabled={actionLoading}
                    className={`flex-1 ${ui.primary}`}
                  >
                    Approve as Verified Woman Driver
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => confirmVerification({ kind: "woman", action: "revoke", label: "woman driver status", notes: "Revoked by admin" })}
                    disabled={actionLoading}
                    className={`flex-1 ${ui.button}`}
                  >
                    Revoke Woman Driver Status
                  </button>
                )}
                {data.safetyMatching?.driverVerificationStatus === "pending" && (
                  <button
                    type="button"
                    onClick={() => confirmVerification({ kind: "woman", action: "reject", label: "woman driver status", notes: "Application rejected by admin" })}
                    disabled={actionLoading}
                    className={ui.danger}
                  >
                    Reject driver verification
                  </button>
                )}
              </div>
            </div>
          </AnimatedCard>

          {/* VERIFICATION CHECKLIST */}
          <AnimatedCard title="Verification checklist" icon={<ShieldCheck size={18} aria-hidden="true" />}>
            <p className={ui.secondary}>Review the evidence for each item before recording a decision.</p>
            <p className={ui.secondary}><strong>{reviewedItems} of {checklist.length} reviewed</strong> · Verified and rejected items count as reviewed.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {checklist.map((p) => {
                const currentStatus = data.driverVerificationStatus?.[p.key] || "pending";
                return (
                  <div key={p.key} className="p-3 bg-[var(--admin-subtle)] rounded-xl border border-[var(--admin-rule)]/80 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{p.label}</p>
                      <span className={`inline-block text-xs capitalize font-semibold px-2 py-0.5 rounded-md border mt-1 ${
                        currentStatus === "verified"
                          ? ui.tonePositive
                          : currentStatus === "rejected"
                          ? ui.toneDanger
                          : ui.toneWarning
                      }`}>
                        {currentStatus}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        aria-label={`Verify ${p.label}`}
                        onClick={() => confirmVerification({ kind: "pillar", action: "verified", pillar: p.key, label: p.label })}
                        disabled={actionLoading || currentStatus === "verified"}
                        className={ui.primary}
                      >
                        Verify
                      </button>
                      <button
                        aria-label={`Reject ${p.label}`}
                        onClick={() => confirmVerification({ kind: "pillar", action: "rejected", pillar: p.key, label: p.label })}
                        disabled={actionLoading || currentStatus === "rejected"}
                        className={ui.danger}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </AnimatedCard>


        </div>

        {/* RIGHT SIDE */}
        <div className="min-w-0 space-y-4">

          {/* DRIVER SHIFT & COOLDOWN CARD */}
          <AnimatedCard title="Driver Shift & Cooldown" icon={<AlertTriangle size={18} />}>
            <div className="space-y-4">
              {/* Cooldown Status Badge & Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--admin-rule)]">
                <div>
                  <p className="text-[11px] font-bold text-[var(--admin-muted)] uppercase tracking-wider">
                    Dispatch Cooldown Status
                  </p>
                  <p className="text-xs text-[var(--admin-muted)] mt-0.5">
                    Triggered after 3+ cancellations in a single shift
                  </p>
                </div>
                {data.shiftAnalytics?.isCooldownActive ? (
                  <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-semibold ${ui.toneDanger}`}>
                    <AlertTriangle size={15} aria-hidden="true" />
                    Cooldown Active
                  </span>
                ) : (
                  <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-semibold ${ui.tonePositive}`}>
                    <CheckCircle size={15} aria-hidden="true" />
                    Normal / Eligible
                  </span>
                )}
              </div>

              {/* Cooldown Details when Active */}
              {data.shiftAnalytics?.isCooldownActive && (
                <div className={`p-3 border rounded-lg text-sm space-y-1.5 ${ui.toneDanger}`}>
                  <div className="flex justify-between items-center font-bold">
                    <span>Remaining Timeout:</span>
                    <span className="font-mono px-2 py-0.5 rounded-md border border-current">
                      {data.shiftAnalytics.cooldownRemainingMinutes} min
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                    <span>Blocked Until:</span>
                    <span className="font-medium">
                      {new Date(data.shiftAnalytics.dispatchBlockedUntil).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  {data.shiftAnalytics.latestCancellationReason && (
                    <div className="pt-1.5 border-t border-current text-xs">
                      <span className="font-bold">Reason: </span>
                      <span>{data.shiftAnalytics.latestCancellationReason}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Shift Metrics Grid */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 bg-[var(--admin-subtle)] rounded-2xl border border-[var(--admin-rule)]">
                  <span className="block text-[10px] font-bold text-[var(--admin-muted)] uppercase tracking-wider">
                    Current Shift Date
                  </span>
                  <span className="text-sm font-black text-[var(--text-primary)]">
                    {data.shiftAnalytics?.shiftDate || new Date().toISOString().split("T")[0]}
                  </span>
                </div>

                <div className="p-3 bg-[var(--admin-subtle)] rounded-2xl border border-[var(--admin-rule)]">
                  <span className="block text-[10px] font-bold text-[var(--admin-muted)] uppercase tracking-wider">
                    Today's Cancellations
                  </span>
                  <span className={`text-sm font-black ${
                    (data.shiftAnalytics?.dailyCancellations || 0) >= 3 ? ui.dangerText : "text-[var(--text-primary)]"
                  }`}>
                    {data.shiftAnalytics?.dailyCancellations ?? 0}
                  </span>
                </div>

                <div className="p-3 bg-[var(--admin-subtle)] rounded-2xl border border-[var(--admin-rule)]">
                  <span className="block text-[10px] font-bold text-[var(--admin-muted)] uppercase tracking-wider">
                    Total All-Time Driver Cancelled
                  </span>
                  <span className="text-sm font-black text-[var(--text-primary)]">
                    {data.shiftAnalytics?.totalDriverCancellations ?? 0}
                  </span>
                </div>

                <div className="p-3 bg-[var(--admin-subtle)] rounded-2xl border border-[var(--admin-rule)]">
                  <span className="block text-[10px] font-bold text-[var(--admin-muted)] uppercase tracking-wider">
                    Driver Shift State
                  </span>
                  <span className={`text-sm font-black ${
                    data.isOnline ? ui.positiveText : "text-[var(--admin-muted)]"
                  }`}>
                    {data.isOnline ? "Online (On Shift)" : "Offline"}
                  </span>
                </div>
              </div>

              {data.shiftAnalytics?.lastCancellationDate && (
                <p className="text-[10px] text-[var(--admin-muted)] font-medium italic pt-1">
                  Last cancellation logged: {new Date(data.shiftAnalytics.lastCancellationDate).toLocaleString()}
                </p>
              )}
            </div>
          </AnimatedCard>

          <AnimatedCard title="Bank Details" icon={<Landmark size={18} />}>
            <InfoRow label="Account Holder" value={data.bank?.accountHolderName} />
            <InfoRow label="IFSC Code" value={data.bank?.ifsc} />
            <InfoRow label="UPI ID" value={data.bank?.upi || "—"} />
          </AnimatedCard>

          {data.vendorStatus === "rejected" && (
            <div
              className={ui.reviewCard}
            >
              <div className={`flex items-center gap-2 font-semibold ${ui.dangerText}`}>
                <XCircle size={18} />
                Documents Rejected
              </div>
              <p className={`text-sm p-4 rounded-lg border ${ui.toneDanger}`}>
                <span className="font-semibold block mb-1">Reason:</span>
                {data.vendorRejectionReason || "Documents were rejected by admin."}
              </p>
            </div>
          )}

          {data.vendorStatus === "pending" && (
            <div
              className={ui.reviewCard}
            >
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck size={18} />
                Admin Decision
              </div>

              <p className="text-sm text-[var(--admin-muted)]">
                Verify documents carefully before approving.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { setDecisionError(""); setShowApprove(true); }}
                  className={ui.primary}
                >
                  Approve Vendor
                </button>

                <button
                  onClick={() => { setDecisionError(""); setShowReject(true); }}
                  className={ui.button}
                >
                  Reject Vendor
                </button>
              </div>
            </div>
          )}

          {data.vendorStatus === "approved" && (
            <div
              className={ui.reviewCard}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Video size={18} />
                Video KYC Verification
              </div>

              {data.videoKycStatus === "approved" ? (
                <div className="space-y-3">
                  <div className={`flex items-center gap-2 border px-4 py-3 rounded-lg text-sm font-semibold ${ui.tonePositive}`}>
                    <CheckCircle size={18} />
                    Video KYC Approved
                  </div>
                  <p className="text-xs text-[var(--admin-muted)]">
                    Vendor identity confirmed. Vendor is eligible to upload vehicle photo and submit fares.
                  </p>
                </div>
              ) : data.videoKycStatus === "in_progress" ? (
                <div className="space-y-4">
                  <div className={`flex items-center gap-2 border px-4 py-3 rounded-lg text-sm font-semibold ${ui.tonePositive}`}>
                    <Clock size={18} />
                    Call Currently In Progress
                  </div>
                  <button
                    onClick={() => router.push(`/video-kyc/${data.videoKycRoomId}`)}
                    className={`w-full ${ui.primary}`}
                  >
                    <Video size={16} /> Join Ongoing Call
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-[var(--admin-muted)]">
                    Documents are verified. Initiate live video verification call with this vendor.
                  </p>
                  {data.videoKycStatus === "rejected" && (
                    <div className={`p-3 border rounded-lg text-sm ${ui.toneDanger}`}>
                      <span className="font-bold">Last KYC Rejected:</span> {data.videoKycRejectionReason || "No reason given"}
                    </div>
                  )}
                  <button type="button"
                    onClick={() => void startCall()}
                    disabled={callPending}
                    className={`w-full ${ui.primary}`}
                  >
                    {callPending ? <Loader2 className="animate-spin" size={16} aria-hidden="true" /> : <Video size={16} aria-hidden="true" />}
                    {callPending ? "Starting video verification…" : "Start Video KYC"}
                  </button>
                  <span className="sr-only" role="status">{callPending ? "Starting video verification…" : ""}</span>
                  {callError && <p className={ui.dialogFeedback} role="alert">{callError}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AdminDecisionDialog open={verification !== null}
        title={verification ? `${verificationLabels[verification.action]} ${verification.label}?` : "Confirm verification decision"}
        description={verification?.kind === "woman"
          ? "This changes whether the driver can be identified as verified for women-driver matching."
          : "This changes the recorded review status for this checklist item."}
        loading={actionLoading} error={decisionError} confirmLabel={verification ? verificationLabels[verification.action] : "Save decision"}
        destructive={verification?.action === "rejected" || verification?.action === "reject" || verification?.action === "revoke"}
        onClose={() => setVerification(null)} onConfirm={() => void saveVerification()} />

      {/* APPROVE MODAL */}
      <ConfirmModal
        open={showApprove}
        title="Approve Vendor?"
        description="Confirm all information has been verified."
        confirmText="Yes, Approve"
        loading={actionLoading}
        error={decisionError}
        onClose={() => setShowApprove(false)}
        onConfirm={() => void decideVendor("approve")}
      />

      {/* REJECT MODAL */}
      <RejectModal
        open={showReject}
        reason={rejectReason}
        setReason={setRejectReason}
        loading={actionLoading}
        error={decisionError}
        onClose={() => setShowReject(false)}
        onConfirm={() => void decideVendor("reject")}
      />
    </main>
  );
}

/* ================= REUSABLE UI ================= */

function AnimatedCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={ui.reviewCard}>
      <h2 className={ui.reviewCardTitle}>{icon}{title}</h2>
      {children}
    </section>
  );
}

function DocPreview({ label, url }: any) {
  const isImage = url?.match(/\.(jpg|jpeg|png|webp)$/i);
  const isPdf = url?.endsWith(".pdf");

  return (
    <div className={ui.documentPreview}>
      <div className="px-3.5 py-2 border-b text-xs sm:text-sm font-semibold [overflow-wrap:anywhere]">
        {label}
      </div>

      <div className="h-44 sm:h-52 flex items-center justify-center bg-[var(--admin-subtle)] overflow-hidden">
        {!url && <span className="text-xs text-[var(--admin-muted)]">Not uploaded</span>}

        {isImage && (
          <img src={url} alt={label} className="w-full h-full object-contain" />
        )}

        {isPdf && <iframe src={url} title={label} className="w-full h-full" />}
      </div>

      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={ui.reviewDocumentLink}
          aria-label={`Open ${label} in a new tab`}
        >
          Open full document<span className="sr-only">: {label} (opens in a new tab)</span>
        </a>
      )}
    </div>
  );
}

function ConfirmModal({ open, title, description, confirmText, loading, error, onClose, onConfirm }: {
  open: boolean; title: string; description?: string; confirmText: string; loading: boolean; error: string;
  onClose: () => void; onConfirm: () => void;
}) {
  return (
    <AdminDecisionDialog open={open} title={title} description={description} confirmLabel={confirmText} loading={loading} error={error} onClose={onClose} onConfirm={onConfirm} />
  );
}

function RejectModal({ open, reason, setReason, loading, error, onClose, onConfirm }: {
  open: boolean; reason: string; setReason: (reason: string) => void; loading: boolean; error: string;
  onClose: () => void; onConfirm: () => void;
}) {
  return (
    <AdminDecisionDialog open={open} title="Reject vendor" confirmLabel="Reject" loading={loading} error={error} destructive
      confirmDisabled={!reason.trim()} onClose={onClose} onConfirm={onConfirm}>
      <label className={ui.secondary}>
        Rejection reason
        <textarea value={reason} onChange={(e) => setReason(e.currentTarget.value)} className={ui.field} rows={3} required />
      </label>
    </AdminDecisionDialog>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className={ui.reviewRow}><span className={ui.secondary}>{label}</span><span>{value ?? "—"}</span></div>;
}

function StatusBadge({ status }: { status?: string }) {
  const tone = status === "approved" || status === "rejected" ? status : "pending";
  const Icon = tone === "approved" ? CheckCircle : tone === "rejected" ? XCircle : Clock;
  return <span className={ui.statusDetail} data-tone={tone}><Icon size={14} aria-hidden="true" /><span className="capitalize">{tone}</span></span>;
}
