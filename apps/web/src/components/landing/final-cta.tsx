import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export function FinalCta() {
  return (
    <section className="border-t border-border/60 py-20 sm:py-24">
      <Reveal className="mx-auto max-w-3xl px-4 text-center sm:px-6">
        <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Send your first event in minutes
        </h2>
        <p className="mt-4 text-muted-foreground">
          Create an account, add an endpoint, and watch the delivery appear.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Button asChild size="lg" className="h-11 px-5 text-base">
            <Link href={routes.register}>
              Create an account <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      </Reveal>
    </section>
  );
}
