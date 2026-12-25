import type { Metadata } from "next";
import { Geist, IBM_Plex_Mono } from "next/font/google";
import localFont from "next/font/local";
import { GOOGLE_FONTS_STYLESHEET_URL } from "@/presets/fonts";
import { Navbar } from "@/components/Navbar";
import { ToastStack } from "@/components/ToastStack";
import "./globals.css";

const dirtyline = localFont({
  src: "../../public/fonts/dirtyline.woff2",
  variable: "--font-dirtyline",
  weight: "400",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-geist",
  display: "swap",
});

const ibmMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Slap228 | Street Typography & Sticker Studio",
  description:
    "Zero-account typography sticker studio for graffiti throw-ups, barrio gothic, Y2K liquid chrome, handstyles, eggshell slaps, and Label 228 sheets.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dirtyline.variable} ${geist.variable} ${ibmMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href={GOOGLE_FONTS_STYLESHEET_URL} />
      </head>
      <body className="min-h-full flex flex-col bg-wall text-spray selection:bg-pink-vivid selection:text-white">
        <Navbar />
        <main className="flex-1 flex flex-col">{children}</main>
        <ToastStack />
      </body>
    </html>
  );
}
