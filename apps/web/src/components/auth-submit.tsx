"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

const subscribe = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export function AuthSubmit({ busy, children }: { busy: boolean; children: ReactNode }) {
  // Keep the form from submitting natively before its client handler is attached.
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  return (
    <Button
      type="submit"
      disabled={!ready}
      busy={busy}
      className="h-11 w-full transition-colors hover:bg-[color-mix(in_oklch,var(--primary)_88%,black)] disabled:opacity-100"
    >
      {children}
    </Button>
  );
}
