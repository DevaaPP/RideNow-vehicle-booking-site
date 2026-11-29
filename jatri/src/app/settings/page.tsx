"use client";

import { HomeIcon } from "@/shared/components/icons/AppIcons";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import {
  User as UserIcon,
  Briefcase,
  Star,
  Lock,
  SunMoon,
  FileText,
  Eye,
  Smartphone,
  Globe,
  HeartHandshake,
  CreditCard,
  ShieldCheck,
  ChevronRight,
  Check,
  X,
  LogOut,
  Trash2,
  Loader2,
  AlertCircle,
  Plus,
  Bell,
  CheckCircle2,
} from "lucide-react";
import RiderPageHead from "@/features/rider/components/RiderPageHead";
import Nav from "@/shared/components/Nav";
import Footer from "@/shared/components/Footer";
import AuthModal from "@/features/auth/components/AuthModal";
import { useTheme, Theme } from "@/context/ThemeContext";
import AccessibleDialog from "@/shared/components/AccessibleDialog";
import { useTranslation, Language, SUPPORTED_LANGUAGES } from "@/context/LanguageContext";
import { usePushNotifications } from "@/shared/hooks/usePushNotifications";
import { performFastSignOut } from "@/lib/authLogout";
import { useSignOut } from "@/shared/hooks/useSignOut";

interface SavedPlace {
  id: string;
  label: string;
  address: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const { userData } = useSelector((state: RootState) => state.user);
  const { data: session, status: sessionStatus } = useSession();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { language, setLanguage, t } = useTranslation();
  const { isSupported, isSubscribed, subscribe, unsubscribe } = usePushNotifications();

  const [mounted, setMounted] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const { isSigningOut, signOutError, handleSignOut } = useSignOut();
  const [savedNotice, setSavedNotice] = useState("");
  const [placeError, setPlaceError] = useState("");

  // Modals state
  const [activeModal, setActiveModal] = useState<
    | null
    | "home"
    | "work"
    | "savedPlaces"
    | "privacy"
    | "appearance"
    | "invoice"
    | "accessibility"
    | "communication"
    | "language"
    | "tip"
    | "payment"
    | "deleteAccount"
  >(null);

  // Local preferences state
  const [homeAddress, setHomeAddress] = useState("");
  const [workAddress, setWorkAddress] = useState("");
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [newPlaceLabel, setNewPlaceLabel] = useState("");
  const [newPlaceAddress, setNewPlaceAddress] = useState("");

  const [gstin, setGstin] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [billingAddress, setBillingAddress] = useState("");

  const [defaultTip, setDefaultTip] = useState<number>(0);
  const [defaultPayment, setDefaultPayment] = useState<string>("wallet");

  // Accessibility toggles
  const [reduceMotion, setReduceMotion] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [hapticFeedback, setHapticFeedback] = useState(true);

  // Communication toggles
  const [whatsappAlerts, setWhatsappAlerts] = useState(true);
  const [smsFallback, setSmsFallback] = useState(true);

  // Privacy toggles
  const [shareTelemetry, setShareTelemetry] = useState(true);
  const [crashReporting, setCrashReporting] = useState(true);

  // Account erasure states
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      setHomeAddress(localStorage.getItem("jaatri_home_address") || "");
      setWorkAddress(localStorage.getItem("jaatri_work_address") || "");
      
      const storedPlaces = localStorage.getItem("jaatri_saved_places");
      if (storedPlaces) {
        setSavedPlaces(JSON.parse(storedPlaces));
      }

      setGstin(localStorage.getItem("jaatri_invoice_gstin") || "");
      setBusinessName(localStorage.getItem("jaatri_invoice_business") || "");
      setBillingAddress(localStorage.getItem("jaatri_invoice_address") || "");

      const storedTip = localStorage.getItem("jaatri_default_tip");
      if (storedTip) setDefaultTip(Number(storedTip));

      const storedPayment = localStorage.getItem("jaatri_default_payment");
      if (storedPayment) setDefaultPayment(storedPayment);

      setReduceMotion(localStorage.getItem("jaatri_reduce_motion") === "true");
      setHighContrast(localStorage.getItem("jaatri_high_contrast") === "true");
      setHapticFeedback(localStorage.getItem("jaatri_haptics") !== "false");

      setWhatsappAlerts(localStorage.getItem("jaatri_whatsapp_alerts") !== "false");
      setSmsFallback(localStorage.getItem("jaatri_sms_fallback") !== "false");
      setShareTelemetry(localStorage.getItem("jaatri_telemetry") !== "false");
    } catch {}
  }, []);

  const saveAddress = (kind: "home" | "work", value: string) => {
    const address = value.trim();
    try {
      localStorage.setItem(`jaatri_${kind}_address`, address);
    } catch {
      setPlaceError("This device couldn’t save the address. Try again without closing this screen.");
      return;
    }
    if (kind === "home") setHomeAddress(address);
    else setWorkAddress(address);
    const label = kind === "home" ? "Home" : "Work";
    setSavedNotice(address ? `${label} address saved on this device.` : `${label} address cleared on this device.`);
    setActiveModal(null);
  };

  const addCustomPlace = () => {
    if (!newPlaceLabel.trim() || !newPlaceAddress.trim()) return;
    const updated = [...savedPlaces, {
      id: Date.now().toString(), label: newPlaceLabel.trim(), address: newPlaceAddress.trim(),
    }];
    try {
      localStorage.setItem("jaatri_saved_places", JSON.stringify(updated));
    } catch {
      setPlaceError("This device couldn’t save the place. Your details are still here.");
      return;
    }
    setSavedPlaces(updated);
    setPlaceError("");
    setSavedNotice("Place saved on this device.");
    setNewPlaceLabel("");
    setNewPlaceAddress("");
  };

  const removeCustomPlace = (id: string) => {
    const updated = savedPlaces.filter((p) => p.id !== id);
    try {
      localStorage.setItem("jaatri_saved_places", JSON.stringify(updated));
    } catch {
      setPlaceError("This device couldn’t remove the place. Try again.");
      return;
    }
    setSavedPlaces(updated);
    setPlaceError("");
    setSavedNotice("Saved place removed.");
  };

  const saveInvoiceInfo = () => {
    try {
      localStorage.setItem("jaatri_invoice_gstin", gstin.trim().toUpperCase());
      localStorage.setItem("jaatri_invoice_business", businessName.trim());
      localStorage.setItem("jaatri_invoice_address", billingAddress.trim());
    } catch {}
    setActiveModal(null);
  };

  const selectTip = (val: number) => {
    setDefaultTip(val);
    try {
      localStorage.setItem("jaatri_default_tip", String(val));
    } catch {}
    setActiveModal(null);
  };

  const selectPayment = (val: string) => {
    setDefaultPayment(val);
    try {
      localStorage.setItem("jaatri_default_payment", val);
    } catch {}
    setActiveModal(null);
  };

  const toggleAccessibility = (key: "motion" | "contrast" | "haptics") => {
    try {
      if (key === "motion") {
        const next = !reduceMotion;
        setReduceMotion(next);
        localStorage.setItem("jaatri_reduce_motion", String(next));
      } else if (key === "contrast") {
        const next = !highContrast;
        setHighContrast(next);
        localStorage.setItem("jaatri_high_contrast", String(next));
        if (next) {
          document.documentElement.classList.add("contrast-more");
        } else {
          document.documentElement.classList.remove("contrast-more");
        }
      } else if (key === "haptics") {
        const next = !hapticFeedback;
        setHapticFeedback(next);
        localStorage.setItem("jaatri_haptics", String(next));
      }
    } catch {}
  };


  const handleDeleteAccount = async () => {
    try {
      setDeletingAccount(true);
      setDeleteError(null);
      const res = await fetch("/api/user/delete-account", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setDeleteSuccess(true);
        setTimeout(async () => {
          if (!(await performFastSignOut("/"))) window.location.replace("/");
        }, 2000);
      } else {
        setDeleteError(data.error || "Failed to process account deletion request");
      }
    } catch (err: any) {
      setDeleteError(err?.message || "Failed to process erasure request");
    } finally {
      setDeletingAccount(false);
    }
  };

  const currentUser = userData || session?.user;
  const currentLang = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  const getAppearanceSubtitle = () => {
    if (theme === "system") return "Use device settings";
    if (theme === "dark") return "Forest Dark";
    return "Warm Ivory (Light)";
  };

  return (
    <div className="w-full min-h-screen bg-[var(--background)] text-[var(--text-primary)] flex flex-col justify-between font-sans transition-colors duration-200">
      <Nav />

      <main tabIndex={-1} className="relative z-10 mx-auto w-full max-w-[56rem] flex-1 px-4 pb-16 pt-24 sm:px-7 sm:pt-28">
        <RiderPageHead current="/settings"
          title="Settings"
          description="Manage how Jaatri looks, sends notifications, and uses your account preferences."
        />

        {/* ── PROFILE HERO TILE (Matching Screenshot) ── */}
        <div className="mb-6">
          {currentUser ? (
            <motion.div
              whileTap={{ scale: 0.98 }}
              onClick={() => router.push("/profile")}
              className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[14px] p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer hover:border-[#142238]/40 dark:hover:border-[#435e76] transition-all"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-14 h-14 rounded-full bg-stone-300 dark:bg-zinc-700/80 text-zinc-700 dark:text-zinc-200 flex items-center justify-center font-bold text-xl shrink-0">
                  {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : <UserIcon size={24} />}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                    {currentUser.name || "Jaatri Member"}
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] truncate">
                    {(currentUser as any).mobileNumber
                      ? `+91 ${(currentUser as any).mobileNumber}`
                      : (currentUser as any).phone || "No phone added"}
                  </p>
                  <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] truncate">
                    {currentUser.email || "No email linked"}
                  </p>
                </div>
              </div>
              <ChevronRight size={20} className="text-[var(--text-secondary)] shrink-0" />
            </motion.div>
          ) : (
            <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[14px] p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full bg-stone-300 dark:bg-zinc-700/80 text-zinc-700 dark:text-zinc-200 flex items-center justify-center font-bold shrink-0">
                  <UserIcon size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">Sign in to Jaatri</h2>
                  <p className="text-xs text-[var(--text-secondary)]">Sync saved places and preferences</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-4 py-2 rounded-[8px] bg-[#213650] hover:bg-[#142238] text-white text-xs font-bold transition cursor-pointer shrink-0"
              >
                Sign In
              </button>
            </div>
          )}
        </div>

        <p role="status" className={savedNotice ? "mb-4 rounded-[8px] bg-[var(--surface-subtle)] p-3 text-sm font-medium" : "sr-only"}>{savedNotice}</p>

        <section id="saved-places" aria-labelledby="saved-places-title" className="mb-7 scroll-mt-28">
          <h2 id="saved-places-title" className="mb-2 px-1 text-sm font-semibold">Saved places</h2>
          <div className="divide-y divide-[var(--border-default)] overflow-hidden rounded-[14px] border border-[var(--border-default)] bg-[var(--surface-raised)]">
            <SettingRow
              icon={HomeIcon}
              title="Home"
              subtitle={homeAddress || "Add home"}
              onClick={() => { setPlaceError(""); setSavedNotice(""); setActiveModal("home"); }}
            />
            <SettingRow
              icon={Briefcase}
              title="Work"
              subtitle={workAddress || "Add work"}
              onClick={() => { setPlaceError(""); setSavedNotice(""); setActiveModal("work"); }}
            />
            <SettingRow
              icon={Star}
              title="Saved places"
              subtitle={savedPlaces.length > 0 ? `${savedPlaces.length} custom places saved` : "Manage quick-access destinations"}
              onClick={() => { setPlaceError(""); setSavedNotice(""); setActiveModal("savedPlaces"); }}
            />
          </div>
        </section>

        <section id="app-display" aria-labelledby="app-display-title" className="mb-7 scroll-mt-28">
          <h2 id="app-display-title" className="mb-2 px-1 text-sm font-semibold">Display and language</h2>
          <div className="divide-y divide-[var(--border-default)] overflow-hidden rounded-[14px] border border-[var(--border-default)] bg-[var(--surface-raised)]">
            <SettingRow
              icon={SunMoon}
              title="Appearance"
              subtitle={getAppearanceSubtitle()}
              onClick={() => setActiveModal("appearance")}
            />
            <SettingRow
              icon={Globe}
              title="Language"
              subtitle={currentLang.nativeName}
              onClick={() => setActiveModal("language")}
            />
            <SettingRow
              icon={Eye}
              title="Accessibility"
              subtitle="Manage your accessibility settings"
              onClick={() => setActiveModal("accessibility")}
            />
          </div>
        </section>

        <section id="privacy-notifications" aria-labelledby="privacy-notifications-title" className="mb-7 scroll-mt-28">
          <h2 id="privacy-notifications-title" className="mb-2 px-1 text-sm font-semibold">Privacy and notifications</h2>
          <div className="divide-y divide-[var(--border-default)] overflow-hidden rounded-[14px] border border-[var(--border-default)] bg-[var(--surface-raised)]">
            <SettingRow
              icon={Lock}
              title="Privacy"
              subtitle="Manage the data you share with us"
              onClick={() => setActiveModal("privacy")}
            />
            <SettingRow
              icon={Smartphone}
              title="Communication"
              subtitle="Choose your preferred contact methods and notification settings"
              onClick={() => setActiveModal("communication")}
            />
          </div>
        </section>

        {/* ── GROUP 2: TRIP PREFERENCES ── */}
        <section aria-labelledby="trip-settings-title" className="mb-7">
          <h2 id="trip-settings-title" className="text-sm font-bold text-[var(--text-primary)] mb-2 px-1">
            Trip preferences
          </h2>

          <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[14px] overflow-hidden divide-y divide-[#b3c8ca]/70 dark:divide-[#425b73] shadow-2xs">
            {/* Tip automatically */}
            <SettingRow
              icon={HeartHandshake}
              title="Tip automatically"
              subtitle={defaultTip > 0 ? `₹${defaultTip} added to every ride` : "Set a default tip amount for every trip"}
              onClick={() => setActiveModal("tip")}
            />

            {/* Default payment */}
            <SettingRow
              icon={CreditCard}
              title="Default payment method"
              subtitle={
                defaultPayment === "wallet"
                  ? "Jaatri Wallet Balance"
                  : defaultPayment === "upi"
                  ? "UPI / QR Code"
                  : "Cash on Drop"
              }
              onClick={() => setActiveModal("payment")}
            />

            <SettingRow
              icon={FileText}
              title="Invoice information"
              subtitle={gstin ? `GSTIN: ${gstin}` : "Manage your tax invoices information"}
              onClick={() => setActiveModal("invoice")}
            />

            {/* Safety information */}
            <SettingRow
              icon={ShieldCheck}
              title="Ride safety"
              subtitle="Learn how in-app alerts and emergency calling work"
              onClick={() => router.push("/safety")}
            />
          </div>
        </section>

        {/* ── GROUP 3: ACCOUNT & SESSION ACTIONS ── */}
        {currentUser && (
          <div className="mb-6 space-y-3">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="w-full py-3.5 px-4 rounded-[12px] bg-[var(--surface-raised)] border border-red-200 dark:border-red-950/60 text-red-700 dark:text-[#ffab9c] font-bold text-sm flex items-center justify-center gap-2 hover:bg-red-50 dark:hover:bg-red-950/20 active:scale-98 transition cursor-pointer disabled:opacity-50"
            >
              {isSigningOut ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Signing out...</span>
                </>
              ) : (
                <>
                  <LogOut size={16} />
                  <span>Sign out</span>
                </>
              )}
            </button>
            {signOutError && <p role="alert" className="mt-2 text-sm text-[var(--text-secondary)]">{signOutError}</p>}

            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteSuccess(false);
                setActiveModal("deleteAccount");
              }}
              className="min-h-11 w-full py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-red-500 transition text-center"
            >
              Request Account Erasure (DPDP Act, 2023)
            </button>
          </div>
        )}
      </main>

      <Footer />

      {/* ── MODALS & BOTTOM SHEETS ── */}
      {activeModal && (
        <AccessibleDialog labelledBy="settings-dialog-title" onClose={() => setActiveModal(null)}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-xl border border-[var(--border-interactive)] bg-[var(--surface-raised)] p-4 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/70 sm:p-6">
              {(activeModal === "home" || activeModal === "work") && (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  const address = String(new FormData(event.currentTarget).get("address") ?? "");
                  saveAddress(activeModal, address);
                }}>
                  <ModalHeader title={activeModal === "home" ? "Home address" : "Work address"} onClose={() => setActiveModal(null)} />
                  <p id="settings-address-help" className="mb-3 text-sm text-[var(--text-secondary)]">
                    Your shortcut is saved on this device. Leave it blank to clear it.
                  </p>
                  <label htmlFor="settings-address" className="mb-1 block text-sm font-semibold">Address or landmark</label>
                  <input id="settings-address" name="address" type="text"
                    aria-describedby="settings-address-help" defaultValue={activeModal === "home" ? homeAddress : workAddress}
                    maxLength={300}
                    className="min-h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--surface-raised)] px-3 text-sm"
                  />
                  {placeError && <p role="alert" className="mt-2 text-sm font-medium">{placeError}</p>}
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <button type="button" onClick={() => setActiveModal(null)} className="min-h-11 rounded-[8px] border border-[var(--border-default)] px-4 text-sm font-semibold">Cancel</button>
                    <button type="submit" className="min-h-11 rounded-[8px] bg-[var(--action-bg)] px-4 text-sm font-semibold text-[var(--action-fg)]">Save address</button>
                  </div>
                </form>
              )}

              {/* SAVED PLACES MODAL */}
              {activeModal === "savedPlaces" && (
                <div className="flex-1 overflow-y-auto">
                  <ModalHeader title="Saved Places" onClose={() => setActiveModal(null)} />
                  <div className="space-y-2 mb-4">
                    {savedPlaces.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)] py-2 text-center">
                        No custom places added yet. Add your favorite gym, airport, or family residence below.
                      </p>
                    ) : (
                      savedPlaces.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between p-3 rounded-[8px] bg-white dark:bg-[#142238] border border-[var(--border-default)]"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="text-xs font-bold text-[var(--text-primary)] truncate">{p.label}</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">{p.address}</p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${p.label}`}
                            onClick={() => removeCustomPlace(p.id)}
                            className="grid size-11 shrink-0 place-items-center p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-[6px]"
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-3 border-t border-[var(--border-default)] space-y-2">
                    <p className="text-sm font-semibold">Add a place</p>
                    {placeError && <p role="alert" className="text-sm font-medium">{placeError}</p>}
                    {savedNotice && <p role="status" className="text-sm font-medium">{savedNotice}</p>}
                    <label htmlFor="saved-place-label" className="block text-xs font-semibold">Place label</label>
                    <input
                      id="saved-place-label" type="text"
                      value={newPlaceLabel}
                      onChange={(e) => setNewPlaceLabel(e.target.value)}
                      placeholder="Label (e.g. Gym, Airport, Parents)"
                      className="w-full bg-white dark:bg-[#142238] border border-[var(--border-default)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                    />
                    <label htmlFor="saved-place-address" className="block text-xs font-semibold">Place address or landmark</label>
                    <input
                      id="saved-place-address" type="text"
                      value={newPlaceAddress}
                      onChange={(e) => setNewPlaceAddress(e.target.value)}
                      placeholder="Full Address / Landmark"
                      className="w-full bg-white dark:bg-[#142238] border border-[var(--border-default)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={addCustomPlace}
                      disabled={!newPlaceLabel.trim() || !newPlaceAddress.trim()}
                      className="min-h-11 w-full rounded-[8px] bg-[var(--action-bg)] px-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-40"
                    >
                      Add Place
                    </button>
                  </div>
                </div>
              )}

              {/* APPEARANCE MODAL */}
              {activeModal === "appearance" && (
                <div>
                  <ModalHeader title="Appearance & Theme" onClose={() => setActiveModal(null)} />
                  <div className="space-y-2 mb-4">
                    {[
                      { key: "system", label: "Use device settings", desc: "Matches your system dark/light mode" },
                      { key: "dark", label: "Forest Dark", desc: "Signature deep emerald & forest aesthetic" },
                      { key: "light", label: "Warm Ivory (Light)", desc: "Soft Assamese ivory & emerald palette" },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setTheme(opt.key as Theme);
                          setActiveModal(null);
                        }}
                        className={`w-full p-3.5 rounded-[10px] border flex items-center justify-between text-left transition ${
                          theme === opt.key
                            ? "border-[#213650] bg-[var(--surface-subtle)]"
                            : "border-[var(--border-default)] bg-white dark:bg-[#142238]"
                        }`}
                      >
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">{opt.label}</p>
                          <p className="text-[11px] text-[var(--text-secondary)]">{opt.desc}</p>
                        </div>
                        {theme === opt.key && <Check size={18} className="text-[#213650] dark:text-[#A8E0C0]" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* INVOICE INFORMATION MODAL */}
              {activeModal === "invoice" && (
                <div>
                  <ModalHeader title="Tax Invoice Information" onClose={() => setActiveModal(null)} />
                  <p className="text-xs text-[var(--text-secondary)] mb-3">
                    These credentials will appear on all your downloaded GST Tax Invoices.
                  </p>
                  <div className="space-y-2.5 mb-4">
                    <div>
                      <label className="text-[11px] font-bold text-[#4d6374] uppercase block mb-1" htmlFor="invoice-gstin">GSTIN Number</label>
                      <input
                        type="text"
                        id="invoice-gstin" value={gstin}
                        onChange={(e) => setGstin(e.target.value)}
                        placeholder="e.g. 18AABCR1234F1Z5"
                        className="w-full bg-white dark:bg-[#142238] border border-[var(--border-default)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] uppercase outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#4d6374] uppercase block mb-1" htmlFor="invoice-company">Company / Legal Name</label>
                      <input
                        type="text"
                        id="invoice-company" value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Acme Tech Solutions Pvt Ltd"
                        className="w-full bg-white dark:bg-[#142238] border border-[var(--border-default)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#4d6374] uppercase block mb-1" htmlFor="invoice-address">Billing Address</label>
                      <input
                        type="text"
                        id="invoice-address" value={billingAddress}
                        onChange={(e) => setBillingAddress(e.target.value)}
                        placeholder="e.g. GS Road, Christian Basti, Guwahati"
                        className="w-full bg-white dark:bg-[#142238] border border-[var(--border-default)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="px-4 py-2 rounded-[8px] text-xs font-semibold text-[#4d6374]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveInvoiceInfo}
                      className="px-5 py-2 rounded-[8px] bg-[#213650] text-white text-xs font-bold"
                    >
                      Save Invoice Info
                    </button>
                  </div>
                </div>
              )}

              {/* ACCESSIBILITY MODAL */}
              {activeModal === "accessibility" && (
                <div>
                  <ModalHeader title="Accessibility Preferences" onClose={() => setActiveModal(null)} />
                  <div className="space-y-3 mb-4">
                    <ToggleOption
                      title="Reduce Motion"
                      description="Minimizes smooth page and sheet spring transitions"
                      checked={reduceMotion}
                      onChange={() => toggleAccessibility("motion")}
                    />
                    <ToggleOption
                      title="High Contrast"
                      description="Maximizes border lines and high-contrast text markers"
                      checked={highContrast}
                      onChange={() => toggleAccessibility("contrast")}
                    />
                    <ToggleOption
                      title="Tactile Feedback"
                      description="Haptic vibration when tapping buttons and tabs"
                      checked={hapticFeedback}
                      onChange={() => toggleAccessibility("haptics")}
                    />
                  </div>
                </div>
              )}

              {/* COMMUNICATION MODAL */}
              {activeModal === "communication" && (
                <div>
                  <ModalHeader title="Communication Channels" onClose={() => setActiveModal(null)} />
                  <div className="space-y-3 mb-4">
                    <ToggleOption
                      title="Push Notifications"
                      description="Instant alerts when driver arrives or trip status updates"
                      checked={isSubscribed}
                      onChange={async () => {
                        if (isSubscribed) await unsubscribe();
                        else await subscribe();
                      }}
                    />
                    <ToggleOption
                      title="WhatsApp Trip Alerts"
                      description="Receive booking confirmation and tracking links on WhatsApp"
                      checked={whatsappAlerts}
                      onChange={() => {
                        const next = !whatsappAlerts;
                        setWhatsappAlerts(next);
                        try {
                          localStorage.setItem("jaatri_whatsapp_alerts", String(next));
                        } catch {}
                      }}
                    />
                    <ToggleOption
                      title="SMS Fallback"
                      description="Emergency SMS receipts if internet connectivity drops"
                      checked={smsFallback}
                      onChange={() => {
                        const next = !smsFallback;
                        setSmsFallback(next);
                        try {
                          localStorage.setItem("jaatri_sms_fallback", String(next));
                        } catch {}
                      }}
                    />
                  </div>
                </div>
              )}

              {/* LANGUAGE MODAL */}
              {activeModal === "language" && (
                <div>
                  <ModalHeader title="Select App Language" onClose={() => setActiveModal(null)} />
                  <div className="space-y-2 mb-4">
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => {
                          setLanguage(lang.code);
                          setActiveModal(null);
                        }}
                        className={`w-full p-3.5 rounded-[10px] border flex items-center justify-between text-left transition ${
                          language === lang.code
                            ? "border-[#213650] bg-[var(--surface-subtle)]"
                            : "border-[var(--border-default)] bg-white dark:bg-[#142238]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">{lang.flag}</span>
                          <div>
                            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]"><span lang={lang.code}>{lang.nativeName}</span></p>
                            <p className="text-[11px] text-[var(--text-secondary)]">{lang.name}</p>
                          </div>
                        </div>
                        {language === lang.code && <Check size={18} className="text-[#213650] dark:text-[#A8E0C0]" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* TIP PREFERENCES MODAL */}
              {activeModal === "tip" && (
                <div>
                  <ModalHeader title="Default Tip Amount" onClose={() => setActiveModal(null)} />
                  <p className="text-xs text-[var(--text-secondary)] mb-3">
                    Automatically adds a tip to thank your driver partner upon safe trip completion.
                  </p>
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {[
                      { val: 0, label: "No tip (₹0)" },
                      { val: 10, label: "₹10" },
                      { val: 20, label: "₹20" },
                      { val: 50, label: "₹50" },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => selectTip(opt.val)}
                        className={`p-3 rounded-[8px] border text-center font-bold text-xs transition ${
                          defaultTip === opt.val
                            ? "border-[#213650] bg-[var(--surface-subtle)] text-[#213650] dark:text-[#A8E0C0]"
                            : "border-[var(--border-default)] bg-white dark:bg-[#142238] text-[var(--text-primary)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* PAYMENT PREFERENCE MODAL */}
              {activeModal === "payment" && (
                <div>
                  <ModalHeader title="Default Payment Method" onClose={() => setActiveModal(null)} />
                  <div className="space-y-2 mb-4">
                    {[
                      { key: "wallet", label: "Jaatri Wallet Balance", desc: "Instant checkout with zero payment failures" },
                      { key: "upi", label: "UPI / QR Code", desc: "Pay with GPay, PhonePe, Paytm, or BHIM" },
                      { key: "cash", label: "Cash on Drop", desc: "Pay driver directly at trip conclusion" },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => selectPayment(opt.key)}
                        className={`w-full p-3.5 rounded-[10px] border flex items-center justify-between text-left transition ${
                          defaultPayment === opt.key
                            ? "border-[#213650] bg-[var(--surface-subtle)]"
                            : "border-[var(--border-default)] bg-white dark:bg-[#142238]"
                        }`}
                      >
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">{opt.label}</p>
                          <p className="text-[11px] text-[var(--text-secondary)]">{opt.desc}</p>
                        </div>
                        {defaultPayment === opt.key && <Check size={18} className="text-[#213650] dark:text-[#A8E0C0]" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* PRIVACY MODAL */}
              {activeModal === "privacy" && (
                <div>
                  <ModalHeader title="Privacy & Data Protection" onClose={() => setActiveModal(null)} />
                  <p className="text-xs text-[var(--text-secondary)] mb-3">
                    Your personal information is governed under Section 12 of India&apos;s Digital Personal Data Protection (DPDP) Act, 2023.
                  </p>
                  <div className="space-y-3 mb-4">
                    <ToggleOption
                      title="Route Telemetry Sharing"
                      description="Saves your telemetry preference on this device. It does not send your location to emergency contacts."
                      checked={shareTelemetry}
                      onChange={() => {
                        const next = !shareTelemetry;
                        setShareTelemetry(next);
                        try {
                          localStorage.setItem("jaatri_telemetry", String(next));
                        } catch {}
                      }}
                    />
                    <ToggleOption
                      title="Anonymous Diagnostics"
                      description="Helps improve map routing accuracy without linking identity"
                      checked={crashReporting}
                      onChange={() => setCrashReporting(!crashReporting)}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      router.push("/privacy");
                    }}
                    className="w-full py-2.5 rounded-[8px] bg-white dark:bg-[#142238] border border-[var(--border-default)] text-xs font-bold text-[var(--text-primary)] hover:bg-black/5"
                  >
                    Read Full Privacy Policy
                  </button>
                </div>
              )}

              {/* DELETE ACCOUNT MODAL */}
              {activeModal === "deleteAccount" && (
                <div>
                  <ModalHeader title="Confirm Account Erasure" onClose={() => setActiveModal(null)} />
                  {deleteError && (
                    <div className="mb-3 p-3 rounded-[8px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span role="alert">{deleteError}</span>
                    </div>
                  )}

                  {deleteSuccess ? (
                    <div className="text-center py-4 space-y-2">
                      <CheckCircle2 size={32} className="text-emerald-500 mx-auto" />
                      <h4 className="text-sm font-bold">Account Erased Successfully</h4>
                      <p className="text-xs text-[#4d6374]">Redirecting you to home...</p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs text-[var(--text-secondary)] mb-3">
                        Are you sure you want to permanently delete your Jaatri account? Your name, mobile number, and saved locations will be scrubbed immediately.
                      </p>
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setActiveModal(null)}
                          className="px-4 py-2 rounded-[8px] text-xs font-semibold text-[#4d6374]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleDeleteAccount}
                          disabled={deletingAccount}
                          className="px-5 py-2 rounded-[8px] bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {deletingAccount ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={16} aria-hidden="true" />}
                          <span>Permanently Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
        </AccessibleDialog>
      )}

      <AuthModal open={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </div>
  );
}

/* ================= HELPER COMPONENTS ================= */

function SettingRow({
  icon: Icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      className="w-full min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition cursor-pointer"
    >
      <div className="flex items-center gap-3.5 min-w-0 pr-2">
        <div className="w-8 h-8 rounded-full bg-stone-200/80 dark:bg-[#263d54] text-[#142238] dark:text-[#A8E0C0] flex items-center justify-center shrink-0">
          <Icon size={17} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
            {title}
          </p>
          <p className="mt-0.5 break-words text-[12px] leading-snug text-[var(--text-secondary)]">
            {subtitle}
          </p>
        </div>
      </div>
      <ChevronRight size={17} className="text-[#4d6374]/60 dark:text-[#b3cbd1]/60 shrink-0" />
    </motion.button>
  );
}

function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between pb-3 border-b border-[#b3c8ca]/70 dark:border-[#425b73] mb-3">
      <h2 id="settings-dialog-title" data-dialog-heading tabIndex={-1} className="text-base font-bold text-[var(--text-primary)]">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close settings dialog"
        className="grid min-h-11 min-w-11 place-items-center rounded-[6px] hover:bg-black/5 dark:hover:bg-white/5 text-[var(--text-secondary)]"
      >
        <X size={18} />
      </button>
    </div>
  );
}

function ToggleOption({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between p-3 rounded-[10px] bg-white dark:bg-[#142238] border border-[var(--border-default)]">
      <div className="min-w-0 pr-3">
        <p className="text-xs font-bold text-[var(--text-primary)]">{title}</p>
        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        onClick={onChange}
        role="switch" aria-checked={checked} aria-label={title}
        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 p-0.5 cursor-pointer ${
          checked ? "bg-[#213650]" : "bg-stone-300 dark:bg-zinc-700"
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}
