import type { ReactNode } from "react";

export const metadata = { title: "Shared trip tracking", robots: { index: false, follow: false } };

export default function PageLayout({ children }: { children: ReactNode }) {
  return children;
}
