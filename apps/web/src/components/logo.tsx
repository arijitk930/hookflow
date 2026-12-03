import { Webhook } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
        <Webhook className="size-5" aria-hidden />
      </span>
      {showName && <span className="text-lg font-semibold tracking-tight">HookFlow</span>}
    </span>
  );
}
