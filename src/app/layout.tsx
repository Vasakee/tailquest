import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SolanaProvider } from "@/components/SolanaProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TailQuest — Daily Solana Long-Tail Market Game & Wallet Companion",
  description:
    "Play a 60-second daily market challenge powered by CoinGecko API, inspect any Solana token in plain English, grade your wallet, and swap safely via Jupiter.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F8FAF9] font-sans text-slate-900">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
