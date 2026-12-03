"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

const links = [
  { href: "#how-it-works", label: "Walkthrough" },
  { href: "#developers", label: "Integration" },
  { href: "#security", label: "Security" },
  { href: "#faq", label: "FAQ" },
];
const topArea = 72;
const scrollTolerance = 12;

// A floating pill that never spans the full width. The negative margin lets the hero sit behind it.

export function SiteHeader() {
  const [active, setActive] = useState<string>();
  const [atTop, setAtTop] = useState(true);
  const [isHidden, setIsHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const sections = links.flatMap(({ href }) => {
      const section = document.getElementById(href.slice(1));
      return section ? [{ href, section }] : [];
    });
    let frame = 0;
    let hidden = false;
    let scrollExtreme = Math.max(window.scrollY, 0);

    const sync = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const position = Math.max(window.scrollY, 0);
        setAtTop(position <= 1);
        const nextHidden = position > topArea && (hidden
          ? scrollExtreme - position < scrollTolerance
          : position - scrollExtreme >= scrollTolerance);

        // Measure from the furthest point in the previous direction, so tiny movements do not toggle the bar.
        if (nextHidden !== hidden) {
          hidden = nextHidden;
          scrollExtreme = position;
          setIsHidden(hidden);
        } else {
          scrollExtreme = hidden ? Math.max(scrollExtreme, position) : Math.min(scrollExtreme, position);
        }

        setActive(sections.findLast(({ section }) => section.getBoundingClientRect().top <= 132)?.href);
      });
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  return (
    <header
      className={cn(
        "pointer-events-none sticky top-0 z-40 -mb-[4.5rem] px-3 pt-4 sm:px-6",
        "motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-out",
        isHidden && !menuOpen && "-translate-y-[calc(100%+1rem)] has-[:focus-visible]:translate-y-0"
      )}
    >
      <div className={cn(
        "pointer-events-auto mx-auto flex h-14 items-center gap-2 rounded-full border border-border/70 bg-background/90 py-2 pr-2 pl-2.5 shadow-lg shadow-black/10 backdrop-blur-xl sm:pl-4",
        "motion-safe:transition-[max-width] motion-safe:duration-250 motion-safe:ease-out",
        atTop ? "max-w-[60rem]" : "max-w-4xl"
      )}>
        <Link href={routes.home} aria-label="HookFlow home" className="shrink-0">
          <Logo className="max-[369px]:[&>span:last-child]:hidden" />
        </Link>
        <nav aria-label="Sections" className="ml-3 hidden items-center gap-0.5 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={active === link.href ? "location" : undefined}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground motion-safe:transition-colors",
                active === link.href && "bg-accent text-accent-foreground"
              )}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle className="rounded-full" />
          <Button asChild variant="ghost" size="sm" className="hidden rounded-full md:inline-flex">
            <Link href={routes.login}>Sign in</Link>
          </Button>
          <Button asChild size="sm" className="rounded-full px-4">
            <Link href={routes.register}>Get started</Link>
          </Button>
          <DropdownMenu modal={false} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="rounded-full md:hidden" aria-label="Open navigation">
                <Menu aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={12} className="w-44 motion-reduce:animate-none">
              {links.map(({ href, label }) => (
                <DropdownMenuItem asChild key={href}>
                  <a href={href} aria-current={active === href ? "location" : undefined}>{label}</a>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={routes.login}>Sign in</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
