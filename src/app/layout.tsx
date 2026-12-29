import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Mono } from "next/font/google";
import localFont from "next/font/local";
import { Navbar } from "@/components/Navbar";
import { ToastStack } from "@/components/ToastStack";
import { GlobalPreloader } from "@/components/GlobalPreloader";
import { PwaManager } from "@/components/PwaManager";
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

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0c0b0f" },
    { media: "(prefers-color-scheme: light)", color: "#f5f5f5" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL("https://slap228.sleepdeprived.workers.dev"),
  title: "Slap228 | Street Sticker Press",
  description:
    "Press your own throw-ups, handstyles, blackletter, Y2K chrome, eggshell tags, and 228 slap sheets straight in the browser. No AI, no login wall, no watermark.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Slap228",
  },
  icons: {
    apple: "/icons/icon-180.png",
  },
  openGraph: {
    title: "Slap228 | Street Sticker Press",
    description:
      "Tags, throw-ups, chrome, eggshell & 228 sheets straight in your browser. Zero AI, no login wall, no watermark.",
    url: "https://slap228.sleepdeprived.workers.dev",
    siteName: "Slap228",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Slap228 Street Sticker Press",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Slap228 | Street Sticker Press",
    description:
      "Tags, throw-ups, chrome, eggshell & 228 sheets straight in your browser. Zero AI, no login wall, no watermark.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dirtyline.variable} ${geist.variable} ${ibmMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var t=localStorage.getItem("color-scheme");if(t==="dark"||t==="light"){var m=document.querySelector(\'meta[name="color-scheme"]\');if(m)m.content=t;}}catch(e){}',
          }}
        />
        <link
          rel="preload"
          href="/slap228-nav-kid.webp"
          as="image"
          type="image/webp"
          fetchPriority="high"
        />
        <link
          rel="preload"
          href="/slap228-sticker.webp"
          as="image"
          type="image/webp"
          fetchPriority="high"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-full flex flex-col bg-wall text-spray selection:bg-pink-vivid selection:text-white">
        <GlobalPreloader />
        <PwaManager />
        <Navbar />
        <main className="flex-1 flex flex-col">{children}</main>
        <ToastStack />
      </body>
    </html>
  );
}
