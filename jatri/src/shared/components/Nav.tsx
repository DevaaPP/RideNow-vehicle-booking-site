"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useRef, useId } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  X,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Wallet,
  ArrowRight,
  HelpCircle,
  FileText,
  Star,
  User as UserIcon,
  Tag,
  Car,
  Loader2,
  Settings as SettingsIcon,
} from "lucide-react";
import AuthModal from "@/features/auth/components/AuthModal";
import { useDispatch, useSelector } from "react-redux";
import { AppDispatch, RootState } from "@/redux/store";
import { useSession } from "next-auth/react";
import { setUserData } from "@/redux/userSlice";
import { useSignOut } from "@/shared/hooks/useSignOut";
import axios from "axios";
import LanguageSelector from "./LanguageSelector";
import NotificationToggle from "./NotificationToggle";
import ThemeToggle from "./ThemeToggle";
import AccessibleDialog from "./AccessibleDialog";
import { LocalizedText, useTranslation } from "@/context/LanguageContext";

const NAV_ITEMS = ["Home", "Bookings", "Fleet", "FAQ", "Contact"];
const NAV_ROUTES: Record<string, string> = {
  Home: "/",
  Bookings: "/bookings",
  Fleet: "/fleet",
  FAQ: "/faq",
  Contact: "/contact",
};
const NAV_KEYS: Record<string, string> = {
  Home: "nav.home",
  Bookings: "nav.bookings",
  Fleet: "nav.fleet",
  FAQ: "nav.faq",
  Contact: "nav.contact",
};

export default function Nav({ user: propUser }: { user?: any } = {}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  // Auto-open login modal if redirected back with OAuth error parameter or via custom event
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("error")) {
      setAuthOpen(true);
    }

    const handleOpenAuth = () => setAuthOpen(true);
    window.addEventListener("open-auth-modal", handleOpenAuth);
    return () => window.removeEventListener("open-auth-modal", handleOpenAuth);
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const profilePanelId = useId();
  const drawerId = useId();
  const drawerTitleId = useId();
  const mobileProfileTitleId = useId();

  const [pendingCount, setPendingCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [passengerActiveRide, setPassengerActiveRide] = useState<any | null>(null);

  const pathname = usePathname();
  const router = useRouter();
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const dispatch = useDispatch<AppDispatch>();
  const { userData } = useSelector((state: RootState) => state.user);
  const { data: session, status } = useSession();

  const currentUser = userData || propUser || (status === "authenticated" ? session?.user : null);
  const isVendorRoute = pathname?.startsWith("/partner") || pathname?.startsWith("/partners");

  useEffect(() => {
    if (propUser && !userData) {
      dispatch(setUserData(propUser));
    }
  }, [propUser, userData, dispatch]);

  /* Fetch vendor counts */
  useEffect(() => {
    if (currentUser?.role !== "vendor" && !isVendorRoute) return;

    const fetchCounts = async () => {
      try {
        const res = await axios.get("/api/partner/bookings/counts", {
          headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
        });
        setPendingCount(res.data.pending || 0);
        setActiveCount(res.data.active || 0);
      } catch {}
    };

    fetchCounts();
  }, [currentUser?.role, isVendorRoute]);

  /* Fetch passenger active ride */
  useEffect(() => {
    let isMounted = true;

    if (!currentUser || currentUser?.role === "vendor" || isVendorRoute) {
      Promise.resolve().then(() => {
        if (isMounted) setPassengerActiveRide(null);
      });
      return () => {
        isMounted = false;
      };
    }

    const checkActive = async () => {
      try {
        const res = await axios.get("/api/booking/my-active", {
          headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
        });
        if (!isMounted) return;
        if (res.data?.booking) {
          setPassengerActiveRide(res.data.booking);
        } else {
          setPassengerActiveRide(null);
        }
      } catch {
        if (isMounted) setPassengerActiveRide(null);
      }
    };

    checkActive();
    const interval = setInterval(checkActive, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [currentUser, isVendorRoute]);

  /* Close menus on route change */
  useEffect(() => {
    Promise.resolve().then(() => {
      setMenuOpen(false);
      setProfileOpen(false);
      setMobileProfileOpen(false);
    });
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeHiddenDisclosure = () => {
      if (desktop.matches) {
        setMenuOpen(false);
        setMobileProfileOpen(false);
      } else setProfileOpen(false);
    };
    desktop.addEventListener("change", closeHiddenDisclosure);
    return () => desktop.removeEventListener("change", closeHiddenDisclosure);
  }, []);

  /* Desktop outside click for profile */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const { isSigningOut: isLoggingOut, signOutError, handleSignOut: handleLogout } = useSignOut();

  /* Desktop navigation items with 300% visual prominence */
  const renderNavItems = () => {
    if (currentUser?.role === "vendor" || isVendorRoute) {
      return (
        <nav className="flex items-center gap-1 sm:gap-2 lg:gap-3" aria-label="Partner Navigation">
          <Link
            href="/partners/dashboard"
            className={`text-[13px] xl:text-[14px] font-semibold px-3 py-2 transition ${
              pathname === "/partners/dashboard"
                ? "jaatri-nav-active rounded-[7px]"
                : "text-[#142238]/80 dark:text-[#f3f8f6]/80 hover:text-[#142238] dark:hover:text-[#F3F1E8] hover:bg-black/5 dark:hover:bg-white/5 rounded-[8px]"
            }`}
          >
            <LocalizedText id="nav.dashboard" fallback="Dashboard" />
          </Link>

          <Link
            href="/partner/active-ride"
            className={`relative text-[13px] xl:text-[14px] font-semibold px-3 py-2 transition ${
              pathname === "/partner/active-ride"
                ? "jaatri-nav-active rounded-[7px]"
                : "text-[#142238]/80 dark:text-[#f3f8f6]/80 hover:text-[#142238] dark:hover:text-[#F3F1E8] hover:bg-black/5 dark:hover:bg-white/5 rounded-[8px]"
            }`}
          >
            <LocalizedText id="nav.activeRide" fallback="Active Ride" />
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-2 w-5 h-5 bg-[#E34222] dark:bg-[#E06A50] text-white text-[11px] rounded-full flex items-center justify-center font-black">
                {pendingCount}
              </span>
            )}
          </Link>

          <Link
            href="/partner/pending-requests"
            className={`relative text-[13px] xl:text-[14px] font-semibold px-3 py-2 transition ${
              pathname === "/partner/pending-requests"
                ? "jaatri-nav-active rounded-[7px]"
                : "text-[#142238]/80 dark:text-[#f3f8f6]/80 hover:text-[#142238] dark:hover:text-[#F3F1E8] hover:bg-black/5 dark:hover:bg-white/5 rounded-[8px]"
            }`}
          >
            <LocalizedText id="nav.requests" fallback="Requests" />
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-2 w-5 h-5 bg-[#E34222] dark:bg-[#E06A50] text-white text-[11px] rounded-full flex items-center justify-center font-black">
                {pendingCount}
              </span>
            )}
          </Link>

          <Link
            href="/partner/bookings"
            className={`relative text-[13px] xl:text-[14px] font-semibold px-3 py-2 transition ${
              pathname === "/partner/bookings"
                ? "jaatri-nav-active rounded-[7px]"
                : "text-[#142238]/80 dark:text-[#f3f8f6]/80 hover:text-[#142238] dark:hover:text-[#F3F1E8] hover:bg-black/5 dark:hover:bg-white/5 rounded-[8px]"
            }`}
          >
            <LocalizedText id="nav.bookings" fallback="Bookings" />
            {activeCount > 0 && (
              <span className="absolute -top-1 -right-2 w-5 h-5 bg-emerald-600 dark:bg-emerald-500 text-white text-[11px] rounded-full flex items-center justify-center font-black">
                {activeCount}
              </span>
            )}
          </Link>

          <Link
            href="/partner/wallet"
            className={`text-[13px] xl:text-[14px] font-semibold px-3 py-2 transition ${
              pathname === "/partner/wallet"
                ? "jaatri-nav-active rounded-[7px]"
                : "text-[#142238]/80 dark:text-[#f3f8f6]/80 hover:text-[#142238] dark:hover:text-[#F3F1E8] hover:bg-black/5 dark:hover:bg-white/5 rounded-[8px]"
            }`}
          >
            <LocalizedText id="nav.wallet" fallback="Wallet" />
          </Link>
        </nav>
      );
    }

    return (
      <nav className="flex items-center gap-1.5 sm:gap-2 lg:gap-3" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const href = NAV_ROUTES[item];
          const active = pathname === href;
          return (
            <Link
              key={item}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`text-base sm:text-[13px] xl:text-[14px] px-3.5 sm:px-4 py-1.5 sm:py-2 transition-all duration-150 active:scale-[0.97] ${
                active
                  ? "jaatri-nav-active rounded-lg"
                  : "text-[#142238]/85 dark:text-[#f3f8f6]/85 hover:text-[#142238] dark:hover:text-[#F3F1E8] hover:bg-black/5 dark:hover:bg-white/5 font-semibold rounded-[8px]"
              }`}
            >
              <LocalizedText id={NAV_KEYS[item] || item} fallback={item} />
            </Link>
          );
        })}

        {currentUser?.role === "admin" && (
          <Link
            href="/admin/dashboard"
            className="text-base sm:text-[17px] lg:text-[18px] font-bold px-4 sm:px-5 py-2 sm:py-2.5 rounded-[8px] text-amber-900 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-300 hover:bg-black/5 dark:hover:bg-white/5 transition active:scale-95"
          >
            Admin Panel
          </Link>
        )}
      </nav>
    );
  };

  return (
    <>
      {/* ================= SEAMLESS HEADER / NAVBAR ================= */}
      <header
        className="jaatri-shell-header fixed top-0 left-0 w-full z-50 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto h-[68px] sm:h-20 md:h-24 pt-1 sm:pt-0 flex items-center justify-between transition-all duration-300">
          {/* LEFT: BRAND LOGO */}
          <div className="flex items-center gap-4 sm:gap-6 lg:gap-8">
            <Link
              href={currentUser?.role === "vendor" || isVendorRoute ? "/partners/dashboard" : "/"}
              className="flex items-center flex-shrink-0 active:scale-98 transition group py-1"
              aria-label="Jaatri Home"
            >
              <Image
                src="/logojatri.png"
                alt="Jaatri by RideNow"
                width={260}
                height={82}
                className="h-8 sm:h-9 lg:h-11 w-auto object-contain block dark:hidden"
                priority
              />
              <Image
                src="/logojatri-dark.webp"
                alt="Jaatri by RideNow"
                width={260}
                height={82}
                className="h-8 sm:h-9 lg:h-11 w-auto object-contain hidden dark:block"
                priority
              />
            </Link>

            {/* DESKTOP NAV */}
            <div className="hidden lg:flex items-center">{renderNavItems()}</div>
          </div>

          {/* RIGHT: ONGOING RIDE, TOOLS & PROFILE */}
          <div className="flex items-center gap-2 sm:gap-3 relative">
            {/* Passenger Ongoing Ride Indicator */}
            {passengerActiveRide && (
              <Link
                href={`/ride/${passengerActiveRide._id}`}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 text-xs sm:text-sm font-black animate-pulse transition hover:bg-emerald-500/30 active:scale-95"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>Ongoing Ride</span>
              </Link>
            )}

            {/* Desktop Notification, Language & Theme controls */}
            <div className="hidden lg:flex items-center gap-2">
              <NotificationToggle />
              <ThemeToggle variant="pill" />
              <LanguageSelector variant="pill" />
            </div>

            {/* DESKTOP PROFILE BUTTON & DROPDOWN */}
            <div className="hidden lg:block relative" ref={profileRef}
              onKeyDown={(event) => {
                if (profileOpen && event.key === "Escape") {
                  event.stopPropagation();
                  setProfileOpen(false);
                  profileButtonRef.current?.focus();
                }
              }}
            >
              {currentUser ? (
                <>
                  <button
                    type="button"
                    ref={profileButtonRef}
                    onClick={() => setProfileOpen((p) => !p)}
                    aria-expanded={profileOpen}
                    aria-controls={profileOpen ? profilePanelId : undefined}
                    className="w-11 h-11 rounded-full bg-forest dark:bg-[#365671] text-white font-black text-base flex items-center justify-center shadow-md active:scale-95 transition hover:bg-forest-hover dark:hover:bg-[#406780]"
                    aria-label="Account options"
                  >
                    {currentUser.name?.charAt(0).toUpperCase() || "P"}
                  </button>

                  {profileOpen && (
                      <div id={profilePanelId}
                        className="absolute top-14 right-0 w-[340px] bg-white dark:bg-[#1a2d45] text-zinc-950 dark:text-[#f3f8f6] rounded-[14px] shadow-lg border border-zinc-200 dark:border-[#4e697f] overflow-hidden z-50"
                      >
                        <UberProfileDropdown
                          userData={currentUser}
                          handleLogout={handleLogout}
                          isLoggingOut={isLoggingOut} signOutError={signOutError}
                          router={router}
                          onClose={() => setProfileOpen(false)}
                        />
                      </div>
                  )}
                </>
              ) : status === "loading" || isVendorRoute ? (
                <div className="w-11 h-11 rounded-[8px] bg-stone-200 dark:bg-[#263d54] animate-pulse border border-stone-300 dark:border-[#4e697f]" />
              ) : (
                <button
                  onClick={() => setAuthOpen(true)}
                  data-shell-primary
                  className="px-6 py-2.5 rounded-[8px] font-bold text-[15px] sm:text-[16px] transition shadow-xs active:scale-95 bg-[#213650] hover:bg-[#142238] dark:bg-[#354f68] dark:hover:bg-[#213650] text-white"
                >
                  <LocalizedText id="nav.signIn" fallback="Sign In" />
                </button>
              )}
            </div>

            {/* MOBILE HEADER RIGHT CONTROLS */}
            <div className="lg:hidden flex items-center gap-1.5">
              <NotificationToggle variant="circular" />

              {/* MOBILE QUICK SIGN IN / PROFILE BUTTON */}
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => setMobileProfileOpen(true)}
                  aria-haspopup="dialog"
                  className="w-9 h-9 rounded-full bg-[#142238] dark:bg-[#365671] text-white font-black flex items-center justify-center text-xs shadow-sm active:scale-95 transition hover:bg-[#101c2f] dark:hover:bg-[#406780]"
                  aria-label="Open Profile Details"
                >
                  {currentUser.name?.charAt(0).toUpperCase() || "P"}
                </button>
              ) : status === "loading" || isVendorRoute ? (
                <div className="w-9 h-9 rounded-[8px] bg-stone-200 dark:bg-[#263d54] animate-pulse border border-stone-300 dark:border-[#4e697f]" />
              ) : (
                <button
                  onClick={() => setAuthOpen(true)}
                  data-shell-primary
                  className="px-3.5 py-1.5 rounded-[8px] text-xs font-extrabold shadow-2xs active:scale-[0.97] transition bg-[#213650] hover:bg-[#142238] dark:bg-[#354f68] dark:hover:bg-[#213650] text-white"
                >
                  <LocalizedText id="nav.signIn" fallback="Sign In" />
                </button>
              )}

              {/* MOBILE HAMBURGER BUTTON */}
              {(
                <button
                  type="button"
                  onClick={() => setMenuOpen((p) => !p)}
                  className="p-1.5 rounded-[8px] active:scale-90 transition cursor-pointer text-[#142238] dark:text-[#f3f8f6] hover:bg-black/5 dark:hover:bg-white/5"
                  aria-expanded={menuOpen}
                  aria-haspopup="dialog"
                  aria-controls={menuOpen ? drawerId : undefined}
                  aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                >
                  {menuOpen ? <X size={22} /> : <Menu size={22} />}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ================= UBER-STYLE FULLSCREEN MOBILE MENU DRAWER ================= */}
      {menuOpen && (
        <AccessibleDialog id={drawerId} labelledBy={drawerTitleId} onClose={() => setMenuOpen(false)}
          className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-y-auto bg-[var(--background)] px-6 py-6 text-[var(--text-primary)] backdrop:bg-black/70">
          <div className="flex min-h-full flex-col justify-between">
            <h2 id={drawerTitleId} data-dialog-heading tabIndex={-1} className="sr-only">Site navigation</h2>
            {/* TOP BAR INSIDE DRAWER */}
            <div>
              <div className="flex items-center justify-between pb-6 border-b border-[#b3c8ca]/80 dark:border-[#4e697f]">
                <Link
                  href="/" prefetch={true}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center active:scale-95 transition"
                >
                  <Image
                    src="/logojatri.png"
                    alt="Jaatri"
                    width={180}
                    height={66}
                    className="h-10 w-auto object-contain block dark:hidden"
                  />
                  <Image
                    src="/logojatri-dark.webp"
                    alt="Jaatri"
                    width={180}
                    height={66}
                    className="h-10 w-auto object-contain hidden dark:block"
                  />
                </Link>

                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="w-11 h-11 rounded-full bg-white dark:bg-[#263d54] border border-[#b3c8ca] dark:border-[#4e697f] text-[#142238] dark:text-[#f3f8f6] flex items-center justify-center active:scale-90 transition hover:bg-black/5 dark:hover:bg-white/5"
                  aria-label="Close menu"
                >
                  <X size={24} />
                </button>
              </div>

              {/* Passenger Active Ride Banner in Mobile Drawer */}
              {passengerActiveRide && (
                <div className="mt-4">
                  <Link
                    href={`/ride/${passengerActiveRide._id}`}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center justify-between p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold text-sm transition active:scale-98"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-ping" />
                      <span>Active Ride in Progress</span>
                    </div>
                    <ArrowRight size={16} />
                  </Link>
                </div>
              )}

              <nav aria-label="Mobile menu links" className="mt-6 grid gap-5">
                {currentUser?.role === "vendor" || isVendorRoute ? (
                  <>
                    <div className="grid gap-1">
                      <h3 className="text-sm font-semibold text-[var(--text-secondary)]">Driving</h3>
                      <DrawerLink href="/partners/dashboard" current={pathname} close={() => setMenuOpen(false)} primary>
                        <LocalizedText id="nav.dashboard" fallback="Dashboard" />
                      </DrawerLink>
                      <DrawerLink href="/partner/pending-requests" current={pathname} close={() => setMenuOpen(false)} count={pendingCount} countLabel="pending">
                        <LocalizedText id="nav.requests" fallback="Requests" />
                      </DrawerLink>
                      <DrawerLink href="/partner/active-ride" current={pathname} close={() => setMenuOpen(false)} count={activeCount} countLabel="active">
                        <LocalizedText id="nav.activeRide" fallback="Active Ride" />
                      </DrawerLink>
                      <DrawerLink href="/partner/bookings" current={pathname} close={() => setMenuOpen(false)}>
                        <LocalizedText id="nav.bookings" fallback="Bookings" />
                      </DrawerLink>
                      <DrawerLink href="/partner/wallet" current={pathname} close={() => setMenuOpen(false)}>
                        <LocalizedText id="nav.walletEarnings" fallback="Wallet & Earnings" />
                      </DrawerLink>
                    </div>
                  </>
                ) : (
                  <div className="grid gap-1">
                    <h3 className="text-sm font-semibold text-[var(--text-secondary)]">Rides</h3>
                    <DrawerLink href="/book" current={pathname} close={() => setMenuOpen(false)} primary={!passengerActiveRide}>
                      <LocalizedText id="nav.ride" fallback="Ride" />
                    </DrawerLink>
                    <DrawerLink href="/bookings" current={pathname} close={() => setMenuOpen(false)}>
                      <LocalizedText id="nav.bookings" fallback="Bookings" />
                    </DrawerLink>
                    <DrawerLink href="/fleet" current={pathname} close={() => setMenuOpen(false)}>
                      <LocalizedText id="nav.fleet" fallback="Fleet" />
                    </DrawerLink>
                    <DrawerLink href="/partner/onboard" current={pathname} close={() => setMenuOpen(false)}>
                      <LocalizedText id="nav.drive" fallback="Drive with Jaatri" />
                    </DrawerLink>
                    {currentUser?.role === "admin" && (
                      <DrawerLink href="/admin/dashboard" current={pathname} close={() => setMenuOpen(false)}>Admin dashboard</DrawerLink>
                    )}
                  </div>
                )}
                <div className="grid gap-1">
                  <h3 className="text-sm font-semibold text-[var(--text-secondary)]">Help</h3>
                  <DrawerLink href="/faq" current={pathname} close={() => setMenuOpen(false)}>Frequently asked questions</DrawerLink>
                  <DrawerLink href="/contact" current={pathname} close={() => setMenuOpen(false)}>
                    <LocalizedText id="nav.contact" fallback="Contact" />
                  </DrawerLink>
                </div>
              </nav>
            </div>

            <section aria-labelledby={drawerTitleId + "-prefs"} className="mt-6 space-y-3 border-t border-[var(--border-default)] pt-4">
              <h3 id={drawerTitleId + "-prefs"} className="text-sm font-semibold text-[var(--text-secondary)]">Account and preferences</h3>
              {!currentUser && (
                <button type="button" onClick={() => { setMenuOpen(false); setAuthOpen(true); }}
                  className="flex min-h-11 w-full items-center justify-between rounded-lg border border-[var(--border-interactive)] px-3 text-sm font-semibold">
                  <LocalizedText id="nav.signIn" fallback="Sign in or create an account" />
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <ThemeToggle variant="pill" />
                <LanguageSelector variant="pill" />
              </div>
            </section>
          </div>
        </AccessibleDialog>
      )}

      {mobileProfileOpen && currentUser && (
        <AccessibleDialog labelledBy={mobileProfileTitleId} onClose={() => setMobileProfileOpen(false)}
          className="fixed inset-x-0 bottom-0 m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-xl border-t border-[var(--border-interactive)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-xl backdrop:bg-black/70">
          <div className="flex items-center justify-between gap-3 px-6 pt-4">
            <h2 id={mobileProfileTitleId} data-dialog-heading tabIndex={-1} className="text-lg font-bold">Account options</h2>
            <button type="button" aria-label="Close account options" onClick={() => setMobileProfileOpen(false)}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-[var(--surface-subtle)]">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <UberProfileDropdown userData={currentUser} handleLogout={handleLogout} isLoggingOut={isLoggingOut} signOutError={signOutError}
            router={router} onClose={() => setMobileProfileOpen(false)} mobile />
        </AccessibleDialog>
      )}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}

function DrawerLink({ href, current, close, primary, count, countLabel, children }: {
  href: string; current: string | null; close: () => void; primary?: boolean;
  count?: number; countLabel?: string; children: React.ReactNode;
}) {
  const active = current === href;
  return (
    <Link href={href} onClick={close} aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-base font-semibold ${primary
        ? "bg-[var(--action-bg)] text-[var(--action-fg)]" : active
        ? "jaatri-nav-active" : "hover:bg-[var(--surface-subtle)]"}`}>
      <span>{children}</span>
      {count ? (
        <>
          <span className="rounded-full border border-current px-2 text-xs" aria-hidden="true">{count}</span>
          <span className="sr-only">, {count} {countLabel}</span>
        </>
      ) : primary ? <ArrowRight size={16} aria-hidden="true" /> : null}
    </Link>
  );
}

/* ================= UBER-STYLE PROFILE DROPDOWN COMPONENT ================= */
function UberProfileDropdown({
  userData,
  handleLogout,
  isLoggingOut,
  signOutError,
  router,
  onClose,
  mobile,
}: {
  userData: any;
  handleLogout: () => void;
  isLoggingOut?: boolean;
  signOutError: string;
  router: any;
  onClose: () => void;
  mobile?: boolean;
}) {
  return (
    <div className={mobile ? "p-6 pb-10" : "p-5"}>
      {/* 1. USER HEADER WITH STAR RATING & AVATAR */}
      <div className="flex items-center justify-between pb-4 border-b border-zinc-100 dark:border-[#425b73]">
        <div className="min-w-0 pr-3">
          <p className="font-extrabold text-xl text-zinc-900 dark:text-[#f3f8f6] truncate">
            {userData?.name || "RideNow Member"}
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-[#263d54] text-zinc-800 dark:text-[#f3f8f6] text-xs font-bold">
              <Star size={12} className="fill-amber-400 text-amber-400" />
              <span>{userData?.rating ? Number(userData.rating).toFixed(1) : "5.0"}</span>
            </div>
            <span className="text-xs uppercase font-extrabold text-[var(--text-secondary)] tracking-wider">
              {userData?.role === "vendor" ? "Partner" : "Rider"}
            </span>
          </div>
        </div>

        <div className="w-12 h-12 rounded-full bg-zinc-900 dark:bg-[#365671] text-white flex items-center justify-center font-black text-lg flex-shrink-0 shadow-sm">
          {userData?.name?.charAt(0).toUpperCase() || "R"}
        </div>
      </div>

      {/* 2. THREE QUICK-ACTION TILES (HELP, WALLET, ACTIVITY) */}
      <div className="grid grid-cols-3 gap-2 py-3.5 border-b border-zinc-100 dark:border-[#425b73]">
        <button
          onClick={() => {
            onClose();
            router.push("/faq");
          }}
          className="flex flex-col items-center justify-center p-3 rounded-2xl bg-zinc-100 dark:bg-[#263d54] hover:bg-zinc-200 dark:hover:bg-[#2a425a] transition active:scale-95 text-zinc-800 dark:text-[#f3f8f6]"
        >
          <HelpCircle size={22} className="text-zinc-700 dark:text-[#b3cbd1] mb-1" />
          <span className="text-xs font-bold">Help</span>
        </button>

        <button
          onClick={() => {
            onClose();
            router.push(userData?.role === "vendor" ? "/partner/wallet" : "/wallet");
          }}
          className="flex flex-col items-center justify-center p-3 rounded-2xl bg-zinc-100 dark:bg-[#263d54] hover:bg-zinc-200 dark:hover:bg-[#2a425a] transition active:scale-95 text-zinc-800 dark:text-[#f3f8f6]"
        >
          <Wallet size={22} className="text-zinc-700 dark:text-[#b3cbd1] mb-1" />
          <span className="text-xs font-bold">Wallet</span>
        </button>

        <button
          onClick={() => {
            onClose();
            router.push(userData?.role === "vendor" ? "/partner/bookings" : "/bookings");
          }}
          className="flex flex-col items-center justify-center p-3 rounded-2xl bg-zinc-100 dark:bg-[#263d54] hover:bg-zinc-200 dark:hover:bg-[#2a425a] transition active:scale-95 text-zinc-800 dark:text-[#f3f8f6]"
        >
          <FileText size={22} className="text-zinc-700 dark:text-[#b3cbd1] mb-1" />
          <span className="text-xs font-bold">Activity</span>
        </button>
      </div>

      {/* 3. UBER CASH / RIDENOW WALLET BANNER */}
      <div
        onClick={() => {
          onClose();
          router.push(userData?.role === "vendor" ? "/partner/wallet" : "/wallet");
        }}
        className="mt-3.5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#263d54] border border-zinc-200/80 dark:border-[#4e697f] flex items-center justify-between cursor-pointer hover:bg-zinc-100 dark:hover:bg-[#2a425a] transition active:scale-98"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-[#b3cbd1]">RideNow Wallet</p>
          <p className="text-sm font-semibold text-zinc-700 dark:text-[#b3cbd1] mt-0.5">Available Balance</p>
        </div>
        <p className="text-2xl font-black text-zinc-950 dark:text-[#f3f8f6]">₹{userData?.walletBalance || 0}</p>
      </div>

      {/* 4. STRUCTURED ACTION LINKS */}
      <div className="py-2 divide-y divide-zinc-100 dark:divide-[#425b73] text-sm font-semibold text-zinc-800 dark:text-[#f3f8f6]">
        <button
          onClick={() => {
            onClose();
            router.push("/profile");
          }}
          className="w-full flex items-center gap-3 py-3 px-2 hover:bg-zinc-100 dark:hover:bg-[#263d54] rounded-xl transition text-left cursor-pointer"
        >
          <UserIcon size={18} className="text-zinc-600 dark:text-[#b3cbd1]" />
          <span>Manage account</span>
          <ChevronRight size={16} className="ml-auto text-zinc-400 dark:text-zinc-600" />
        </button>

        <button
          onClick={() => {
            onClose();
            router.push("/settings");
          }}
          className="w-full flex items-center gap-3 py-3 px-2 hover:bg-zinc-100 dark:hover:bg-[#263d54] rounded-xl transition text-left cursor-pointer"
        >
          <SettingsIcon size={18} className="text-zinc-600 dark:text-[#b3cbd1]" />
          <span>Settings</span>
          <ChevronRight size={16} className="ml-auto text-zinc-400 dark:text-zinc-600" />
        </button>

        {userData?.role !== "vendor" ? (
          <button
            onClick={() => {
              onClose();
              router.push("/partner/onboard/vehicle");
            }}
            className="w-full flex items-center gap-3 py-3 px-2 hover:bg-zinc-100 dark:hover:bg-[#263d54] rounded-xl transition text-left"
          >
            <Car size={18} className="text-zinc-600 dark:text-[#b3cbd1]" />
            <span>Drive with RideNow</span>
            <ChevronRight size={16} className="ml-auto text-zinc-400 dark:text-zinc-600" />
          </button>
        ) : (
          <button
            onClick={() => {
              onClose();
              router.push("/partners/dashboard");
            }}
            className="w-full flex items-center gap-3 py-3 px-2 hover:bg-zinc-100 dark:hover:bg-[#263d54] rounded-xl transition text-left"
          >
            <ShieldCheck size={18} className="text-zinc-600 dark:text-[#b3cbd1]" />
            <span>Partner Dashboard</span>
            <ChevronRight size={16} className="ml-auto text-zinc-400 dark:text-zinc-600" />
          </button>
        )}

        {userData?.role === "admin" && (
          <button
            onClick={() => {
              onClose();
              router.push("/admin/dashboard");
            }}
            className="w-full flex items-center gap-3 py-3 px-2 hover:bg-zinc-100 dark:hover:bg-[#263d54] rounded-xl transition text-left text-amber-600 dark:text-amber-400"
          >
            <ShieldCheck size={18} />
            <span>Admin Control Panel</span>
            <ChevronRight size={16} className="ml-auto text-amber-500 dark:text-amber-400" />
          </button>
        )}
      </div>

      {/* 5. RED SIGN OUT BUTTON */}
      <button
        onClick={handleLogout}
        disabled={isLoggingOut}
        className="w-full mt-2 py-3 rounded-2xl text-red-600 dark:text-[#E06A50] font-bold hover:bg-red-50 dark:hover:bg-[#E34222]/10 transition active:scale-98 text-center text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {isLoggingOut ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Signing out...</span>
          </>
        ) : (
          <span>Sign out</span>
        )}
      </button>
      {signOutError && <p role="alert" className="px-2 pb-2 text-sm text-[var(--text-secondary)]">{signOutError}</p>}
    </div>
  );
}