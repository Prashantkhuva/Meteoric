import { Suspense } from "react";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { AdminShell } from "./admin-shell";
import type { ReactNode } from "react";

// Only for menus portalled into <body>, outside the wrapper that sets Satoshi.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

// Same files the mobile app ships (mobile/assets/fonts).
const satoshi = localFont({
  src: [
    {
      path: "../../public/fonts/Satoshi-Medium.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/Satoshi-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/fonts/Satoshi-Bold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/fonts/Satoshi-Black.ttf",
      weight: "900",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-satoshi",
});

const clash = localFont({
  src: [
    {
      path: "../../public/fonts/ClashDisplay-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/fonts/ClashDisplay-SemiBold.ttf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/fonts/ClashDisplay-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-clash",
});

interface AdminLayoutProps {
  children: ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <div
      data-admin
      className={`${satoshi.variable} ${clash.variable} font-a-body`}
    >
      <Suspense fallback={<div className="min-h-screen bg-a-background" />}>
        <AdminShell portalFontClass={inter.variable}>{children}</AdminShell>
      </Suspense>
    </div>
  );
}
