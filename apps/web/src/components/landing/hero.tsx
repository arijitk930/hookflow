import Link from "next/link";
import { ArrowRight, Code } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { HeroPreview } from "./hero-preview";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[32rem] bg-[radial-gradient(60rem_28rem_at_50%_-8rem,color-mix(in_oklch,var(--primary)_28%,transparent),transparent)]"
      />
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-14 px-4 pt-32 pb-20 sm:px-6 lg:grid-cols-2 lg:pt-40 lg:pb-28">
        <div>
          <Reveal>
            <Badge variant="outline" className="h-7 px-3">
              Open source · In active development
            </Badge>
          </Reveal>
          <Reveal delay={0.08}>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Webhook delivery you can <span className="text-link">see</span> and trust.
            </h1>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
              Send one event to HookFlow. It signs each request, delivers it to every matching
              endpoint, retries failures with backoff, and records every attempt so you can see
              exactly what happened.
            </p>
          </Reveal>
          <Reveal delay={0.24} className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11 px-5 text-base">
              <Link href={routes.register}>
                Get started <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 px-5 text-base">
              <a href="https://github.com/arijitk930/hookflow">
                <Code aria-hidden /> View source
              </a>
            </Button>
          </Reveal>
        </div>
        <Reveal delay={0.2} y={28}>
          <HeroPreview />
        </Reveal>
      </div>
    </section>
  );
}
