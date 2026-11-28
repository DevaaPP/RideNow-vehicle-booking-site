"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AuthModal from "@/features/auth/components/AuthModal";
import { partnerAction } from "./PartnerWorkspace";

export default function StartDriverRegistration({ signedIn }: { signedIn: boolean }) {
  const [signIn, setSignIn] = useState(false);

  if (signedIn) return <Link href="/partner/onboard/vehicle" className={partnerAction}>
    Start registration <ArrowRight size={16} aria-hidden="true" />
  </Link>;

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setSignIn(true)} className={partnerAction}>
      Sign in to start <ArrowRight size={16} aria-hidden="true" />
    </button>
    <AuthModal open={signIn} onClose={() => setSignIn(false)} />
  </>;
}
