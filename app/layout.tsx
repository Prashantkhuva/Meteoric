import "../src/index.css";
import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import ClientLayout from "./client-layout";
import { Bricolage_Grotesque } from "next/font/google";
import ErrorBoundary from "@/components/sections/ErrorBoundary";
import JsonLd from "@/components/seo/JsonLd";
import { buildOrganizationJsonLd, buildWebSiteJsonLd } from "@/lib/seo/jsonLd";
import {
  SITE_URL,
  SITE_NAME,
  SITE_TITLE,
  TITLE_TEMPLATE,
  DEFAULT_DESCRIPTION,
  GOOGLE_SITE_VERIFICATION,
  ogImage,
} from "@/lib/seo/config";

// Variable font: next/font only accepts the optical size axis without a fixed weight list.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-bricolage",
});

// No root-level canonical here: every indexable page declares its own
// self-referencing canonical. A root canonical would leak to /login,
// /editor, and /not-found.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: TITLE_TEMPLATE },
  description: DEFAULT_DESCRIPTION,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  robots: "index, follow",
  ...(GOOGLE_SITE_VERIFICATION
    ? { verification: { google: GOOGLE_SITE_VERIFICATION } }
    : {}),
  openGraph: {
    siteName: SITE_NAME,
    locale: "en_US",
    type: "website",
    title: SITE_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: `${SITE_URL}/`,
    images: ogImage(SITE_TITLE),
  },
  twitter: {
    card: "summary_large_image",
    site: "@prashantkhuva_",
    creator: "@prashantkhuva_",
    title: SITE_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [`${SITE_URL}/og.jpg`],
  },
  other: {
    "theme-color": "#111111",
    referrer: "origin-when-cross-origin",
    "og:image:secure_url": `${SITE_URL}/og.jpg`,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={bricolage.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.setAttribute('data-reveal','on');if(!sessionStorage.getItem('intro')&&!/^\\/(admin|login|oauth|editor)/.test(location.pathname)){sessionStorage.setItem('intro','1');document.documentElement.setAttribute('data-intro','on')}}}catch(e){}",
          }}
        />
        <JsonLd data={buildOrganizationJsonLd()} />
        <JsonLd data={buildWebSiteJsonLd()} />
        <script
          src="https://analytics.ahrefs.com/analytics.js"
          data-key="Sp6fJOBHvNDqwfTbQoLFcA"
          async
        />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://analytics.ahrefs.com" />
        <link
          rel="preconnect"
          href={
            process.env.NEXT_PUBLIC_SUPABASE_URL
              ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
              : ""
          }
        />
        <link rel="dns-prefetch" href="https://cal.com" />
        <link
          rel="alternate"
          href="/llms.txt"
          type="text/plain"
          title="LLM-friendly site index"
        />
        <link
          rel="alternate"
          href="/llms-full.txt"
          type="text/plain"
          title="Meteoric extended AI index"
        />
        <link
          rel="alternate"
          href="/feed.xml"
          type="application/rss+xml"
          title="Meteoric Blog"
        />
      </head>
      <body className="font-primary" suppressHydrationWarning>
        <ErrorBoundary>
          <ClientLayout>{children}</ClientLayout>
        </ErrorBoundary>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
