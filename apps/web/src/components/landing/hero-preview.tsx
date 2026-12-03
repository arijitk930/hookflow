"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useInView } from "motion/react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeliveryPreview } from "./delivery-preview";
import type { DeliveryPhase } from "./delivery-example";

const scenes = [
  { phase: "accepted", duration: 950 },
  { phase: "sending", duration: 900 },
  { phase: "retrying", duration: 1900 },
  { phase: "delivered", duration: 0 },
] as const satisfies readonly { phase: DeliveryPhase; duration: number }[];

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const introAttribute = "data-hookflow-splash";
const clientReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;
const serverReducedMotion = () => false;
const introFinished = () => !document.documentElement.hasAttribute(introAttribute);
const serverIntroFinished = () => false;

function subscribeToMotionPreference(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function subscribeToIntro(onChange: () => void) {
  if (introFinished()) return () => undefined;
  const observer = new MutationObserver(() => {
    if (!introFinished()) return;
    observer.disconnect();
    onChange();
  });
  observer.observe(document.documentElement, { attributeFilter: [introAttribute] });
  return () => observer.disconnect();
}

export function HeroPreview() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.2 });
  const reduceMotion = useSyncExternalStore(subscribeToMotionPreference, clientReducedMotion, serverReducedMotion);
  const introReady = useSyncExternalStore(subscribeToIntro, introFinished, serverIntroFinished);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const finished = step === scenes.length - 1;
  const isPaused = paused || finished;

  useEffect(() => {
    if (!introReady || !inView || reduceMotion || isPaused) return;
    const timer = window.setTimeout(() => setStep(step + 1), scenes[step].duration);
    return () => window.clearTimeout(timer);
  }, [introReady, inView, isPaused, reduceMotion, step]);

  return (
    <figure ref={ref} aria-label="Example webhook delivery" className="relative mx-auto w-full max-w-3xl">
      <DeliveryPreview phase={reduceMotion ? "delivered" : scenes[step].phase} />
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-xs text-muted-foreground">
        <span>Sample data. Retry timing is compressed.</span>
        <Button
          variant="ghost"
          size="sm"
          className="hidden motion-safe:inline-flex"
          onClick={() => {
            if (finished) setStep(0);
            setPaused(!isPaused);
          }}
        >
          {finished ? <RotateCcw aria-hidden /> : paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          {finished ? "Replay" : paused ? "Resume" : "Pause"}
        </Button>
      </figcaption>
    </figure>
  );
}
