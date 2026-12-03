"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, LayoutDashboard, LogOut, Send, Settings2, Webhook } from "lucide-react";
import type { UserDto } from "@hookflow/shared";
import { ErrorMessage } from "@/components/common/states";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { api, errorMessage, setUnauthorizedHandler } from "@/lib/api";
import { routes } from "@/lib/routes";
import { useResource } from "@/lib/use-resource";

const navigation = [
  { label: "Overview", icon: LayoutDashboard, href: routes.dashboard },
  { label: "Endpoints", icon: Webhook, href: routes.endpoints },
  { label: "Events", icon: Activity, href: routes.events },
  { label: "Deliveries", icon: Send, href: routes.deliveries },
  { label: "Settings", icon: Settings2, href: routes.settings },
] as const;

const loadUser = (signal: AbortSignal) => api<UserDto>("/auth/me", { signal });

function goToLogin() {
  window.location.replace(routes.login);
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
    <SidebarProvider>
      <Sidebar role="complementary" aria-label="HookFlow navigation">
        <SidebarHeader className="p-4">
          <Link href={routes.dashboard} aria-label="HookFlow overview">
            <Logo />
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              {/* usePathname needs a boundary so the rest of the page can prerender */}
              <Suspense fallback={<div className="h-48" aria-hidden />}>
                <NavigationLinks />
              </Suspense>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="gap-2 p-4">
          <p
            className="truncate text-sm text-muted-foreground"
            title={user?.email}
          >
            {user?.email ?? (error ? "Account unavailable" : "Loading account…")}
          </p>
          {error && (
            <Button variant="ghost" size="sm" onClick={reload}>
              Try again
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={logOut} busy={leaving}>
            <LogOut aria-hidden />
            Log out
          </Button>
          {logoutError && <ErrorMessage>{logoutError}</ErrorMessage>}
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger aria-label="Toggle navigation" />
          <div className="flex-1" />
          <ThemeToggle />
        </header>
        <div className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function NavigationLinks() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <nav aria-label="Main">
    <SidebarMenu>
      {navigation.map(({ label, icon: Icon, href }) => {
        const current = pathname === href || (href !== routes.dashboard && pathname.startsWith(`${href}/`));
        return (
          <SidebarMenuItem key={label}>
            <SidebarMenuButton asChild isActive={current} size="lg" className="text-sm">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                onClick={() => setOpenMobile(false)}
              >
                <Icon aria-hidden />
                <span>{label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
    </nav>
  );
}
