"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, LayoutDashboard, LogOut, Send, Settings2, Webhook } from "lucide-react";
import type { UserDto } from "@hookflow/shared";
import { api, errorMessage, setUnauthorizedHandler } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { Button, ErrorMessage } from "./ui";

// Pages without a link yet are shown as "Soon" rather than as working controls
const navigation = [
  { label: "Overview", icon: LayoutDashboard, href: "/" },
  { label: "Endpoints", icon: Webhook, href: "/endpoints" },
  { label: "Events", icon: Activity, href: "/events" },
  { label: "Deliveries", icon: Send, href: null },
  { label: "Settings", icon: Settings2, href: "/settings" },
] as const;

const loadUser = (signal: AbortSignal) => api<UserDto>("/auth/me", { signal });

function goToLogin() {
  window.location.replace("/login");
}

/**
 * The signed-in layout. Redirecting here is for convenience only: the API is what
 * enforces access, on every request.
 *
 * The page is always rendered, even while the account is loading, so Next.js can
 * prerender it and check that navigating to it is instant.
 */
export function Shell({ children }: { children: ReactNode }) {
  // Runs after the children's effects, but before any of their responses arrive
  useEffect(() => {
    setUnauthorizedHandler(goToLogin);
    return () => setUnauthorizedHandler(null);
  }, []);

  const { data: user, error, reload } = useResource(loadUser);
  const [logoutError, setLogoutError] = useState<string>();
  const [leaving, setLeaving] = useState(false);

  async function logOut() {
    setLeaving(true);
    setLogoutError(undefined);
    try {
      await api("/auth/logout", { method: "POST" });
      goToLogin();
    } catch (err) {
      setLogoutError(errorMessage(err));
      setLeaving(false);
    }
  }

  return (
    <div className="min-h-screen lg:flex">
      <aside className="flex flex-col border-b border-white/8 bg-[#0d1324] p-4 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0 lg:p-5">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500 text-white shadow-lg shadow-violet-500/20">
            <Webhook size={22} aria-hidden />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight">HookFlow</p>
            <p className="text-xs text-slate-500">Webhook infrastructure</p>
          </div>
        </Link>

        {/* On /events/[id] the path is only known at request time */}
        <Suspense fallback={<NavigationLinks pathname="" />}>
          <Navigation />
        </Suspense>

        <div className="mt-4 flex items-center gap-3 border-t border-white/8 pt-4 lg:mt-auto">
          <p className="min-w-0 flex-1 truncate text-sm text-slate-400" title={user?.email}>
            {user?.email ?? (error ? "Account unavailable" : "Loading account…")}
          </p>
          {error && !user && (
            <Button variant="ghost" onClick={reload}>
              Retry
            </Button>
          )}
          <Button variant="ghost" onClick={logOut} busy={leaving}>
            <LogOut size={15} aria-hidden />
            Log out
          </Button>
        </div>
        {logoutError && (
          <div className="mt-3">
            <ErrorMessage>{logoutError}</ErrorMessage>
          </div>
        )}
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-5xl p-5 sm:p-8">{children}</div>
      </main>
    </div>
  );
}

function Navigation() {
  return <NavigationLinks pathname={usePathname()} />;
}

function NavigationLinks({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Main" className="mt-5 flex flex-wrap gap-1 lg:mt-10 lg:flex-col">
      {navigation.map(({ label, icon: Icon, href }) => {
        const base = "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm";
        if (!href) {
          return (
            <span key={label} aria-disabled="true" className={`${base} cursor-not-allowed text-slate-600`}>
              <Icon size={18} aria-hidden />
              {label}
              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] tracking-wide uppercase lg:ml-auto">
                Soon
              </span>
            </span>
          );
        }
        const current = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={label}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`${base} ${
              current
                ? "bg-violet-500/15 font-medium text-violet-300"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Icon size={18} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
