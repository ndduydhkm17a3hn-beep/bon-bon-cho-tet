import type { Metadata, Viewport } from "next";
import {
  Baloo_2,
  Be_Vietnam_Pro,
  Dancing_Script,
  JetBrains_Mono,
} from "next/font/google";
import { InAppBrowserProvider } from "@/components/pwa/InAppBrowserGuard";
import "./globals.css";

const fontDisplay = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["700", "800"],
  variable: "--font-display",
  display: "swap",
});

const fontSans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const fontCalligraphy = Dancing_Script({
  subsets: ["latin", "vietnamese"],
  weight: ["700"],
  variable: "--font-calligraphy",
  display: "swap",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  variable: "--font-mono",
  display: "swap",
});

function resolveSiteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // Fallback below
    }
  }
  return new URL("http://localhost:3000");
}

const SITE_TITLE = "Bon Bon Chở Tết — Recap Bính Ngọ 2026 → Đinh Mùi 2027";
const SITE_DESCRIPTION =
  "Hành trình nhìn lại năm Bính Ngọ 2026 và đếm ngược đón Giao thừa Đinh Mùi 2027 theo phong cách Chợ Hoa Nắng Sớm Việt Nam.";

export const metadata: Metadata = {
  metadataBase: resolveSiteUrl(),
  title: {
    default: SITE_TITLE,
    template: "%s | Bon Bon Chở Tết",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Bon Bon Chở Tết",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Chở Tết 2027",
    statusBarStyle: "default",
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: "/",
    siteName: "Bon Bon Chở Tết",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFBF0",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      data-era="2026"
      className={`${fontDisplay.variable} ${fontSans.variable} ${fontCalligraphy.variable} ${fontMono.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased bg-[var(--bg-primary)] text-[var(--text-primary)] selection:bg-[#FFB703]/40 selection:text-[#231F20]">
        <InAppBrowserProvider>{children}</InAppBrowserProvider>
      </body>
    </html>
  );
}
