import { auth } from "@/auth";
import { PUBLIC_SITE_ORIGIN, PUBLIC_SITE_TITLE, PUBLIC_SITE_DESCRIPTION } from "@/lib/publicSite";
import type { Metadata, Viewport } from "next";
import { Inter, DM_Serif_Display, Outfit } from "next/font/google";
import "./globals.css";
import StoreProvider from "@/redux/StoreProvider";
import InitUser from "@/initUser";
import Provider from "@/Provider";
import PhoneLinkModal from "@/features/auth/components/PhoneLinkModal";
import CookieConsent from "@/shared/components/CookieConsent";
import MobileBottomNav from "@/shared/components/MobileBottomNav";
import { LanguageProvider } from "@/context/LanguageContext";
import { ThemeProvider } from "@/context/ThemeContext";
import SiteSkipLink from "@/shared/components/SiteSkipLink";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
  weight: ["400"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f8f6" },
    { media: "(prefers-color-scheme: dark)", color: "#101c30" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  title: {
    default: PUBLIC_SITE_TITLE,
    template: "%s | Jaatri",
  },
  description: PUBLIC_SITE_DESCRIPTION,
  keywords: [
    "Jaatri",
    "যাত্ৰী",
    "cab booking",
    "auto rickshaw",
    "bike taxi",
    "goods delivery",
    "vehicle booking India",
    "smart cab platform",
    "RideNow",
  ],
  authors: [{ name: "Jaatri Mobility Technologies" }],
  creator: "Jaatri",
  publisher: "Jaatri",
  alternates: {
    canonical: "./",
  },
  icons: {
    icon: [
      { url: "/logojatri.png", type: "image/png" },
      { url: "/logojatri.webp", type: "image/webp" },
      { url: "/favicon.ico" },
    ],
    shortcut: "/logojatri.png",
    apple: "/logojatri.png",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: PUBLIC_SITE_ORIGIN,
    siteName: "Jaatri",
    title: PUBLIC_SITE_TITLE,
    description: PUBLIC_SITE_DESCRIPTION,
    images: [
      {
        url: "/logojatri.png",
        width: 800,
        height: 400,
        alt: "Jaatri Smart Vehicle Booking",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: PUBLIC_SITE_TITLE,
    description: PUBLIC_SITE_DESCRIPTION,
    images: ["/logojatri.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "googlee620573e04cfbb4e",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${dmSerifDisplay.variable} ${outfit.variable}`}
    >
      <head>
        {/* Preload Critical Hero and Branding WebP Images for Instant Rendering */}
        <link rel="preload" as="image" href="/logojatri.webp" media="(prefers-color-scheme: light)" type="image/webp" />
        <link rel="preload" as="image" href="/logojatri-dark.webp" media="(prefers-color-scheme: dark)" type="image/webp" />

        {/* Instant Theme Resolver & Zero-FOUC Initialization */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = null;
                  try {
                    stored = localStorage.getItem('ridenow_theme');
                  } catch(e) {}
                  if (!stored) {
                    var m = document.cookie.match(/(?:^|;\\s*)ridenow_theme=([^;]+)/);
                    if (m) stored = decodeURIComponent(m[1]);
                  }
                  var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
                  var isDark = stored === 'dark' || ((!stored || stored === 'system') && systemDark);
                  var root = document.documentElement;
                  if (isDark) {
                    root.classList.add('dark');
                    root.classList.remove('light');
                    root.style.colorScheme = 'dark';
                    root.style.backgroundColor = '#101c30';
                  } else {
                    root.classList.remove('dark');
                    root.classList.add('light');
                    root.style.colorScheme = 'light';
                    root.style.backgroundColor = '#f3f8f6';
                  }

                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="antialiased bg-[var(--background)] text-[var(--text-primary)] w-full min-h-screen font-sans flex flex-col">
        <SiteSkipLink />
        <Provider session={session}>
          <ThemeProvider>
            <LanguageProvider>
              <StoreProvider>
                <InitUser />
                <PhoneLinkModal />
                <CookieConsent />
                <div id="main-content" tabIndex={-1} className="flex-1 w-full flex flex-col">
                  {children}
                </div>
                <MobileBottomNav />
              </StoreProvider>
            </LanguageProvider>
          </ThemeProvider>
        </Provider>
      </body>
    </html>
  );
}
