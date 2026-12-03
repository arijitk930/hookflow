import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function ErrorMessage({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <Alert variant="destructive" className="flex flex-wrap items-center gap-3">
      <CircleAlert aria-hidden />
      <AlertDescription className="flex-1">{children}</AlertDescription>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}

/** Placeholder rows while data loads. Announced to screen readers as a status. */
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-2">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-3/4" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="items-center border-dashed px-6 py-14 text-center">
      <h2 className="font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function LoadMore({
  show,
  busy,
  error,
  onClick,
}: {
  show: boolean;
  busy: boolean;
  error?: string;
  onClick: () => void;
}) {
  return (
    <>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {show && (
        <div className="text-center">
          <Button variant="outline" onClick={onClick} busy={busy}>
            Load more
          </Button>
        </div>
      )}
    </>
  );
}
