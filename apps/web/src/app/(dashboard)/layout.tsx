import type { Metadata } from "next";
import { Shell } from "@/components/shell";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

// The mobile drawer is portaled to the body, outside the desktop shell.
const sidebarPalette = `
  [data-dashboard-shell], [data-sidebar="sidebar"][data-mobile="true"] {
    --sidebar: oklch(0.975 0.012 292);
    --sidebar-foreground: oklch(0.24 0.025 277);
    --sidebar-accent: oklch(0.925 0.04 291);
    --sidebar-accent-foreground: oklch(0.35 0.15 289);
    --sidebar-border: oklch(0.92 0.02 290);
  }
  .dark [data-dashboard-shell], .dark [data-sidebar="sidebar"][data-mobile="true"] {
    --sidebar: oklch(0.215 0.041 286);
    --sidebar-foreground: oklch(0.96 0.005 275);
    --sidebar-accent: oklch(0.32 0.072 290);
    --sidebar-accent-foreground: oklch(0.94 0.035 292);
    --sidebar-border: oklch(1 0 0 / 9%);
  }
`;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{sidebarPalette}</style>
      <Shell>{children}</Shell>
    </>
  );
}
