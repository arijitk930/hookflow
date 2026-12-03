"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ChevronRight, KeyRound, LayoutDashboard, LoaderCircle, LogOut, RefreshCw, Send, Settings2, UserRound, Webhook } from "lucide-react";
import type { UserDto } from "@hookflow/shared";
import { ErrorMessage } from "@/components/common/states";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { api, errorMessage, setUnauthorizedHandler } from "@/lib/api";
import { routes } from "@/lib/routes";
import { useResource } from "@/lib/use-resource";

const navigation = [
  {
    label: "Monitor",
    items: [
      { label: "Overview", icon: LayoutDashboard, href: routes.dashboard },
      { label: "Events", icon: Activity, href: routes.events },
      { label: "Deliveries", icon: Send, href: routes.deliveries },
    ],
  },
  {
    label: "Manage",
    items: [
      { label: "Endpoints", icon: Webhook, href: routes.endpoints },
      { label: "Settings", icon: Settings2, href: routes.settings },
    ],
  },
] as const;

const navigationItems = navigation.map(({ items }) => items).flat();
const loadUser = (signal: AbortSignal) => api<UserDto>("/auth/me", { signal });

const activeItem = (pathname: string) => navigationItems.find(
  ({ href }) => pathname === href || (href !== routes.dashboard && pathname.startsWith(`${href}/`))
);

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
    <SidebarProvider data-dashboard-shell>
      <Sidebar variant="inset" collapsible="icon" role="complementary" aria-label="HookFlow navigation">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden group-data-[collapsible=icon]:hidden">
          <div className="absolute bottom-[16%] left-[-26%] h-40 w-[150%] rotate-12 rounded-[50%] bg-linear-to-b from-primary/6 to-transparent" />
          <div className="absolute right-[-32%] bottom-[11%] h-36 w-[160%] -rotate-16 rounded-[50%] bg-linear-to-b from-primary/10 to-transparent" />
        </div>
        <SidebarBrand />
        <SidebarSeparator className="relative group-data-[collapsible=icon]:hidden" />
        <SidebarContent className="relative gap-0">
          <Suspense fallback={<div className="h-56" aria-hidden />}>
            <NavigationLinks />
          </Suspense>
        </SidebarContent>
        <SidebarAccount email={user?.email} error={error} onReload={reload} leaving={leaving} onLogout={logOut} />
        <SidebarRail className="max-md:hidden" />
      </Sidebar>
      <SidebarInset className="min-w-0 md:ring-1 md:ring-sidebar-border">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:rounded-t-xl">
          <SidebarTrigger aria-label="Toggle navigation" />
          <div aria-hidden className="h-4 w-px bg-border" />
          <Suspense fallback={<span className="text-sm text-muted-foreground">Dashboard</span>}>
            <DashboardLocation />
          </Suspense>
          <div className="flex-1" />
          <ThemeToggle />
        </header>
        <div className="mx-auto w-full max-w-[90rem] flex-1 p-4 sm:p-7">
          {logoutError && <div className="mb-4"><ErrorMessage>{logoutError}</ErrorMessage></div>}
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function SidebarBrand() {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarHeader className="relative flex-row items-center justify-between">
      <Link
        href={routes.dashboard}
        aria-label="HookFlow overview"
        onClick={() => setOpenMobile(false)}
        className="flex min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 group-data-[collapsible=icon]:px-0"
      >
        <Logo showName={false} className="[&>span:first-child]:size-8 [&>span:first-child]:rounded-lg [&>span:first-child]:shadow-none" />
        <span className="font-semibold tracking-tight group-data-[collapsible=icon]:hidden">HookFlow</span>
      </Link>
      <SidebarTrigger aria-label="Close navigation" className="md:hidden" />
    </SidebarHeader>
  );
}

function NavigationLinks() {
  const pathname = usePathname();
  const active = activeItem(pathname);
  const { setOpenMobile } = useSidebar();
  return (
    <nav aria-label="Main">
      {navigation.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map(({ label, icon: Icon, href }) => {
                const selected = active?.href === href;
                const current = selected && (pathname === href ? "page" : "location");
                return (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton asChild tooltip={label} isActive={selected} className="h-9 gap-2.5">
                      <Link
                        href={href}
                        aria-label={label}
                        aria-current={current || undefined}
                        onClick={() => setOpenMobile(false)}
                      >
                        <Icon aria-hidden />
                        <span className="group-data-[collapsible=icon]:hidden">{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </nav>
  );
}

function DashboardLocation() {
  const pathname = usePathname();
  const label = activeItem(pathname)?.label ?? "Overview";
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
      <Link href={routes.dashboard} className="text-muted-foreground hover:text-foreground">Dashboard</Link>
      <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate font-medium">{label}</span>
    </nav>
  );
}

function SidebarAccount({
  email, error, leaving, onReload, onLogout,
}: {
  email?: string;
  error?: string;
  leaving: boolean;
  onReload: () => void;
  onLogout: () => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const account = email ?? (error ? "Account unavailable" : "Loading account…");
  return (
    <SidebarFooter className="relative">
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                aria-label="Account menu"
                className="gap-2.5 data-[state=open]:bg-sidebar-accent"
              >
                <Avatar className="rounded-lg" aria-hidden>
                  <AvatarFallback className="rounded-lg bg-primary text-sm font-medium text-primary-foreground">
                    {email ? email.charAt(0).toUpperCase() : <UserRound />}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden" title={email}>
                  <span className="block truncate text-xs font-medium">{account}</span>
                  {email && <span className="mt-0.5 block text-[0.6875rem] text-muted-foreground">Signed in</span>}
                </span>
                <ChevronRight className="size-4 text-muted-foreground group-data-[collapsible=icon]:hidden" aria-hidden />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent side={isMobile ? "top" : "right"} align="end" sideOffset={8} className="w-56">
              <DropdownMenuLabel className="truncate" title={email}>{account}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {error && (
                <DropdownMenuItem onSelect={onReload}>
                  <RefreshCw aria-hidden /> Reload account
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href={routes.settings} onClick={() => setOpenMobile(false)}>
                  <KeyRound aria-hidden /> API keys
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
        <SidebarMenuItem className="mt-1 border-t border-sidebar-border pt-1 group-data-[collapsible=icon]:mt-0 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:pt-0">
          <SidebarMenuButton
            tooltip="Log out"
            aria-label="Log out"
            aria-busy={leaving || undefined}
            disabled={leaving}
            onClick={onLogout}
            className="h-9 gap-2.5"
          >
            {leaving ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <LogOut aria-hidden />}
            <span className="group-data-[collapsible=icon]:hidden">{leaving ? "Logging out…" : "Log out"}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  );
}
