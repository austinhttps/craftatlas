import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CraftAtlas — Master Minecraft Seed Map, Cracker & 3D Explorer",
  description:
    "Explore Minecraft Java 1.18–1.21+ worlds with a high-speed WebAssembly seed map, crack exact 64-bit seeds from in-game features, and search curated seeds.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="h-dvh overflow-hidden flex flex-col bg-zinc-950 text-zinc-100 selection:bg-emerald-500/30">
        <Navbar />
        <main className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          {children}
        </main>
      </body>
    </html>
  );
}
