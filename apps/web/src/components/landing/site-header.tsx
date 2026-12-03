import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

const links = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#developers", label: "For developers" },
  { href: "#security", label: "Security" },
  { href: "#faq", label: "FAQ" },
];
// A floating pill that never spans the full width. The negative margin lets the hero sit behind it.

export function SiteHeader() {
  return (
    <header className="pointer-events-none sticky top-0 z-40 -mb-[4.5rem] px-3 pt-4 sm:px-6">
      <div className="pointer-events-auto mx-auto flex h-14 max-w-4xl items-center gap-2 rounded-full border border-border/70 bg-background/70 py-2 pr-2 pl-5 shadow-lg shadow-black/10 ring-1 ring-foreground/5 backdrop-blur-xl">
        <Link href={routes.home} aria-label="HookFlow home">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="ml-3 hidden items-center gap-0.5 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle className="rounded-full" />
          <Button asChild variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
            <Link href={routes.login}>Sign in</Link>
          </Button>
          <Button asChild size="sm" className="rounded-full px-4">
            <Link href={routes.register}>Get started</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
