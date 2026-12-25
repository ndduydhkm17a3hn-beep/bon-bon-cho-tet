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
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "https://bon-bon-cho-tet.vercel.app");

  try {
    return new URL(siteUrl);
  } catch {
    return new URL("https://bon-bon-cho-tet.vercel.app");
  }
}

const SITE_TITLE =
  "Bon Bon Chở Tết — Đêm Hội Hoa Đăng trên Hồ Gương (2026 → 2027)";
const SITE_DESCRIPTION =
  "Hành trình Đêm Hội Hoa Đăng trên Hồ Gương nhìn lại bốn mùa ký ức năm Bính Ngọ 2026 và đếm ngược đón pháo hoa Giao thừa Đinh Mùi 2027.";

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
    statusBarStyle: "black-translucent",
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
  themeColor: "#07060D",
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
