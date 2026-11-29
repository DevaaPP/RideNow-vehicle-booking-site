import { signOut } from "next-auth/react";
import { resetSocketAuth } from "@/lib/socket";
import { store } from "@/redux/store";
import { setUserData } from "@/redux/userSlice";

let pending: Promise<boolean> | undefined;

/** Keep the current page until Auth.js has cleared the browser session. */
export function performFastSignOut(redirectTo = "/"): Promise<boolean> {
  if (pending) return pending;
  pending = signOutAndRedirect(redirectTo).finally(() => { pending = undefined; });
  return pending;
}

async function signOutAndRedirect(redirectTo: string) {
  try {
    await signOut({ redirect: false, redirectTo });
    // The Auth.js client can resolve without reporting a failed sign-out HTTP
    // status. Confirm the browser actually has no authenticated session.
    const response = await fetch("/api/auth/session", {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return false;
    const session: unknown = await response.json();
    if (session !== null && (
      typeof session !== "object" || Array.isArray(session) || Object.keys(session).length !== 0
    )) return false;
  } catch {
    return false;
  }

  try { store.dispatch(setUserData(null)); } catch {}
  try { resetSocketAuth(); } catch {}
  try { localStorage.removeItem("ridenow_booking_draft"); } catch {}
  try { sessionStorage.removeItem("ridenow_booking_draft"); } catch {}
  window.location.replace(redirectTo);
  return true;
}
