import type { Metadata } from "next";
import { Developers } from "@/components/landing/developers";
import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Security } from "@/components/landing/security";

export const metadata: Metadata = {
  title: "HookFlow: webhook delivery you can see and trust",
  description:
    "Send one event. HookFlow signs it, delivers it to every endpoint, retries failures with backoff and records every attempt.",
  openGraph: {
    title: "HookFlow: webhook delivery you can see and trust",
    description: "Signed deliveries, retries with backoff and a complete delivery history.",
    type: "website",
  },
};

export default function Home() {
  return (
    <main>
      <Hero />
      <HowItWorks />
      <Features />
      <Developers />
      <Security />
      <Faq />
      <FinalCta />
    </main>
  );
}
