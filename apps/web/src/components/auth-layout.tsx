import type { ReactNode } from "react";
import Link from "next/link";
import { Activity, Code2, RotateCw } from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { routes } from "@/lib/routes";

const benefits = [
  { icon: RotateCw, title: "Automatic retries", description: "Recover from temporary failures with backoff." },
  { icon: Activity, title: "Delivery monitoring", description: "Track status, latency, and errors for every attempt." },
  { icon: Code2, title: "Built for developers", description: "Integrate with one API call and verify signed requests." },
];

const signal = [18, 28, 22, 38, 56, 33, 43, 32, 62, 81, 51, 69, 93, 71, 52, 65, 80, 58];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-svh w-full bg-card text-card-foreground lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside
        aria-labelledby="auth-brand-heading"
        className="relative isolate hidden overflow-hidden bg-[#18132e] px-10 py-10 text-white lg:flex xl:px-14"
      >
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_100%_0%,#352062,transparent_48%),radial-gradient(ellipse_at_0%_100%,#442483,transparent_54%)]" />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,#ffffff12_1px,transparent_1px),linear-gradient(to_bottom,#ffffff12_1px,transparent_1px)] bg-size-[36px_36px] mask-[linear-gradient(transparent_52%,black)]"
        />
        <div className="mx-auto flex w-full max-w-md flex-col">
          <Link href={routes.home} aria-label="HookFlow home" className="w-fit rounded-lg">
            <Logo className="[&>span:first-child]:shadow-none" />
          </Link>
          <div className="my-auto py-10">
            <h2 id="auth-brand-heading" className="max-w-[12em] text-[clamp(2rem,3.25vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.04em] text-balance">
              Reliable <span className="text-violet-300">webhook delivery</span> and monitoring
            </h2>
            <ul className="mt-8 space-y-5">
              {benefits.map(({ icon: Icon, title, description }) => (
                <li key={title} className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/8 text-violet-200">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium">{title}</p>
                    <p className="mt-0.5 text-sm text-violet-200/85">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div aria-hidden className="relative mt-10 max-w-sm rounded-2xl border border-violet-400/35 bg-[#1f1640]/80 p-4 shadow-xl shadow-violet-950/40">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex gap-1.5">
                  <span className="size-1.5 rounded-full bg-violet-300" />
                  <span className="size-1.5 rounded-full bg-violet-400/65" />
                  <span className="size-1.5 rounded-full bg-violet-400/40" />
                </div>
                <Activity className="size-4 text-violet-300" />
              </div>
              <div className="mt-3 flex h-24 items-end gap-1.5 bg-[repeating-linear-gradient(to_top,transparent_0_23px,#ffffff12_23px_24px)] px-1">
                {signal.map((height, index) => (
                  <span
                    key={height}
                    className="flex-1 rounded-t-sm bg-linear-to-t from-violet-500/30 to-violet-300"
                    style={{ height: `${height}%`, opacity: 0.48 + index / 40 }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>
      <div className="relative grid min-h-svh min-w-0 place-items-center px-6 py-20 sm:px-10">
        <ThemeToggle className="absolute top-4 right-4 rounded-lg border bg-muted/35 sm:top-6 sm:right-6" />
        <div className="w-full max-w-[25rem]">
          <Link href={routes.home} aria-label="HookFlow home" className="mb-7 flex w-fit rounded-lg lg:hidden">
            <Logo className="[&>span:first-child]:shadow-none" />
          </Link>
          {children}
        </div>
      </div>
    </main>
  );
}
