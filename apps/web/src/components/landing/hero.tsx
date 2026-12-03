import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { HeroPreview } from "./hero-preview";

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,var(--accent),transparent_58%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[48px_48px] opacity-50 mask-[radial-gradient(ellipse_at_50%_24%,black,transparent_68%)]"
      />
      <div className="mx-auto max-w-6xl px-4 pt-30 pb-8 sm:px-6 sm:pt-36 sm:pb-12">
        <div className="mx-auto max-w-4xl text-center">
          <h1 className="text-[clamp(2rem,8.6vw,5.75rem)] leading-[0.98] font-semibold tracking-[-0.065em] text-balance motion-safe:animate-in motion-safe:fade-in-80 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
            Send webhooks.<br />
            <span className="text-link">See every attempt.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg">
            Send one event. HookFlow delivers it to every matching endpoint, retries temporary
            failures, and shows you exactly what happened.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            <Button asChild size="lg" className="h-11 px-3 text-sm sm:px-5 sm:text-base">
              <Link href={routes.register}>
                Get started <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 px-3 text-sm sm:px-5 sm:text-base">
              <a href="#how-it-works">
                Watch a delivery <ArrowDown aria-hidden />
              </a>
            </Button>
          </div>
        </div>
        <div className="mt-9 sm:mt-12 motion-safe:animate-in motion-safe:fade-in-80 motion-safe:slide-in-from-bottom-3 motion-safe:duration-500">
          <HeroPreview />
        </div>
      </div>
    </section>
  );
}
