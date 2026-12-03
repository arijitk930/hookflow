import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LandingIntro, LandingIntroScript } from "@/components/landing/intro";
import { Providers } from "@/components/providers";
import { cn } from "@/lib/utils";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "HookFlow",
  description: "Webhook delivery and monitoring for developers",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme and landing intro scripts can update this element before hydration.
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("h-full antialiased", geistSans.variable, geistMono.variable)}
    >
      <head>
        <LandingIntroScript />
      </head>
      <body className="min-h-full flex flex-col">
        <LandingIntro />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
