"use client";

import { useState } from "react";
import { performFastSignOut } from "@/lib/authLogout";

export function useSignOut() {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setSignOutError("");
    if (!(await performFastSignOut())) {
      setSignOutError("Couldn’t confirm sign-out. Check your connection and try again.");
      setIsSigningOut(false);
    }
  }

  return { isSigningOut, signOutError, handleSignOut };
}
