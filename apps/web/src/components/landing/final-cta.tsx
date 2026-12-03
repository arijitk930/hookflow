import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export function FinalCta() {
  return (
    <section className="px-4 pb-16 sm:px-6 sm:pb-22">
      <div className="mx-auto max-w-6xl rounded-3xl border bg-accent px-5 py-12 text-accent-foreground sm:px-10 sm:py-16">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Send your first test webhook
            </h2>
            <p className="mt-3 max-w-xl text-pretty text-muted-foreground">
              Create an account, add an endpoint, and watch the attempt appear in your delivery log.
            </p>
          </div>
          <Button asChild size="lg" className="h-11 shrink-0 px-5 text-base">
            <Link href={routes.register}>Get started <ArrowRight aria-hidden /></Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
