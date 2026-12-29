import type { Metadata } from "next";
import { Inter, Fraunces, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import BirdGuide from "@/components/guide/BirdGuide";
import MotionLayer from "@/components/MotionLayer";
import PlainType from "@/components/PlainType";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  // The Website section sets everything in Helvetica (PlainType), so most
  // pages never use this face. Not preloaded; it loads where it is used.
  preload: false,
});

// Editorial display serif for headings. Optical sizing on, weights we use.
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
});

// Technical monospace for the metadata layer: indices, labels, coordinates.
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  // The Website section sets everything in Helvetica (PlainType), so most
  // pages never use this face. Not preloaded; it loads where it is used.
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://armaankazi.com"),
  title: "Armaan Kazi | Portfolio",
  description: "CS student at Georgia Tech. I build things and write about them.",
  // No og title or description here: link previews fall back to each page's
  // own <title> and description. The image comes from opengraph-image.tsx.
  openGraph: {
    type: "website",
    siteName: "Armaan Kazi",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} ${plexMono.variable} antialiased`}>
      <body className="min-h-screen flex flex-col font-sans relative">
        <PlainType />
        <MotionLayer />
        {/* Hidden until a keyboard user tabs to it. */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-paper focus:px-3 focus:py-2 focus:text-sm focus:text-ink focus:shadow-md"
        >
          Skip to content
        </a>
        <div className="relative z-10 flex flex-col min-h-screen">
          <Navbar />
          <main id="main" tabIndex={-1} className="flex-1 pt-16 outline-none">
            {children}
          </main>
          <Footer />
          {/* The guide birds sit on every page and stay mounted across
              navigation. Inside this wrapper so the menu and lightbox (z-50)
              still draw above them. */}
          <BirdGuide />
        </div>
        <Analytics />
      </body>
    </html>
  );
}
