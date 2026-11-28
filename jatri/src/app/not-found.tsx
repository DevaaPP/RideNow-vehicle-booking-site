import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicHeading, PublicLink, PublicPage } from "@/shared/components/public/PublicPage";

export default function NotFound() {
  return (
    <PublicPage>
      <PublicHeading label="404" title="This page could not be found.">
        The link may be out of date. Start a new ride or return to the home page.
      </PublicHeading>
      <div className="flex flex-wrap items-center gap-5">
        <PublicLink href="/book?fresh=true">Plan a ride</PublicLink>
        <PublicLink href="/" muted>Return to home</PublicLink>
      </div>
      <p className="mt-6 text-sm text-[var(--text-secondary)]">
        Looking for an existing trip?{" "}
        <Link href="/bookings" className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4">
          Open your bookings <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </p>
    </PublicPage>
  );
}
