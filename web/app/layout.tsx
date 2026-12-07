import type { Metadata, Viewport } from "next";
import { Figtree, JetBrains_Mono } from "next/font/google";
import { InstallBanner } from "@/components/install-banner";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

const jbMono = JetBrains_Mono({
  variable: "--font-jbmono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "nah — media downloader",
  description:
    "Paste a link, pick a format, download. Videos and audio from YouTube, TikTok, X, Instagram, Facebook, SoundCloud and more — straight to your device.",
  appleWebApp: {
    capable: true,
    title: "nah",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} ${jbMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <InstallBanner />
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
