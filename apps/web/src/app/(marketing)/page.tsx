import type { Metadata } from "next";
import { Developers } from "@/components/landing/developers";
import { Faq } from "@/components/landing/faq";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Security } from "@/components/landing/security";

export const metadata: Metadata = {
  title: "HookFlow | Send webhooks. See every attempt.",
  description:
    "Send one event. HookFlow signs it, delivers it to every endpoint, retries failures with backoff and records every attempt.",
  openGraph: {
    title: "HookFlow | Send webhooks. See every attempt.",
    description: "Signed deliveries, retries with backoff and a complete delivery history.",
    type: "website",
  },
};

export default function Home() {
  return (
    <main>
      <Hero />
      <HowItWorks />
      <Developers />
      <Security />
      <Faq />
      <FinalCta />
    </main>
  );
}
