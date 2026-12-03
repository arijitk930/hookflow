"use client";

import { useCallback, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { DeliveryAttemptDto, EventDeliveryDto } from "@hookflow/shared";
import { api, errorMessage } from "@/lib/api";
import { isOverdue, outcomeLabel, statusMeta } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorMessage, Loading } from "@/components/common/states";

export function Payload({ payload }: { payload: Record<string, unknown> }) {
  return (
    <Card>
      <pre tabIndex={0} aria-label="Event payload" className="max-h-96 overflow-auto p-5 font-mono text-xs leading-5 text-foreground">
        {JSON.stringify(payload, null, 2)}
      </pre>
    </Card>
  );
}

/** A delivery's current state, its retry button and its attempt history. */
export function DeliveryCard({
  delivery,
  title,
  loadedAt,
  onRetried,
}: {
  delivery: EventDeliveryDto;
  title: ReactNode;
  loadedAt: number;
  onRetried: () => void;
}) {
  const status = statusMeta[delivery.status];
  const headingId = `delivery-${delivery.id}`;

  return (
    <Card className="p-5">
      <article aria-labelledby={headingId}>
        <div className="flex flex-wrap items-center gap-3">
          <h3 id={headingId} className="font-semibold break-all">
            {title}
          </h3>
          {delivery.endpointDeleted && <Badge variant="muted">Endpoint deleted</Badge>}
          <span role="status">
            <Badge variant={status.tone}>{status.label}</Badge>
          </span>
          <span className="text-sm text-muted-foreground sm:ml-auto">
            {delivery.attemptCount} of {delivery.maxAttempts} attempts
          </span>
        </div>

        {delivery.lastError && delivery.status !== "SUCCEEDED" && (
          <p className="mt-3 text-sm break-words text-destructive">{delivery.lastError}</p>
        )}
        {delivery.status === "RETRYING" && delivery.nextAttemptAt && (
          <p className="mt-2 text-sm text-muted-foreground">
            Next attempt: {formatPreciseTime(delivery.nextAttemptAt)}
          </p>
        )}
        {isOverdue(delivery, loadedAt) && (
          <p className="mt-3 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            This should have been sent by now. Check that the worker is running: it queues missed
            deliveries again, usually within about a minute.
          </p>
        )}

        {delivery.status === "FAILED" && <Retry delivery={delivery} onRetried={onRetried} />}

        {delivery.attemptCount > 0 && (
          <Attempts deliveryId={delivery.id} count={delivery.attemptCount} />
        )}
      </article>
    </Card>
  );
}

function Retry({ delivery, onRetried }: { delivery: EventDeliveryDto; onRetried: () => void }) {
  const [sending, setSending] = useState(false);
  // The data that was retried: the button stays busy until newer data arrives
  const [retried, setRetried] = useState<EventDeliveryDto>();
  const [error, setError] = useState<string>();
  const blocked = delivery.retryBlockedReason;
  const reasonId = `retry-reason-${delivery.id}`;

  async function retry() {
    setSending(true);
    setError(undefined);
    try {
      await api(`/deliveries/${delivery.id}/retry`, { method: "POST" });
      setRetried(delivery);
      toast.success("Delivery retry queued");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
      // Also after a refusal: it usually means this screen is out of date
      onRetried();
    }
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={retry}
          busy={sending || retried === delivery}
          disabled={blocked !== null}
          aria-describedby={blocked ? reasonId : undefined}
        >
          <RotateCcw size={15} aria-hidden />
          Retry
        </Button>
        {blocked && (
          <p id={reasonId} className="text-sm text-muted-foreground">
            {blocked}
          </p>
        )}
      </div>
      {/* Not repeated once the refreshed data shows the same reason */}
      {error && error !== blocked && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </div>
  );
}

function Attempts({ deliveryId, count }: { deliveryId: string; count: number }) {
  // `count` isn't sent: a new value means there is a new attempt to fetch
  const load = useCallback(
    (signal: AbortSignal) =>
      api<DeliveryAttemptDto[]>(`/deliveries/${deliveryId}/attempts`, { signal }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deliveryId, count]
  );
  const { data: attempts, error, reload } = useResource(load);

  return (
    <div className="mt-4 border-t border-border pt-2">
      {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
      {!attempts && !error && <Loading label="Loading attempts…" />}
      <ol aria-label="Attempts" className="divide-y divide-border">
        {attempts?.map((attempt) => (
          <li key={attempt.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-medium">Attempt {attempt.attemptNumber}</span>
              <Badge variant={attempt.outcome === "SUCCESS" ? "success" : "danger"}>
                {outcomeLabel[attempt.outcome]}
              </Badge>
              {attempt.statusCode !== null && (
                <span className="font-mono text-xs text-foreground">HTTP {attempt.statusCode}</span>
              )}
              <span className="text-muted-foreground">{attempt.durationMs} ms</span>
              <span className="text-muted-foreground sm:ml-auto">{formatPreciseTime(attempt.startedAt)}</span>
            </div>
            {attempt.errorMessage && (
              <p className="mt-1.5 break-words text-muted-foreground">{attempt.errorMessage}</p>
            )}
            {attempt.responseBody && (
              <details className="mt-2">
                <summary className="cursor-pointer text-link">Response body</summary>
                {/* Untrusted text from the receiver: rendered as text, never as markup */}
                <pre tabIndex={0} className="mt-2 max-h-60 overflow-auto rounded-lg bg-background p-3 font-mono text-xs break-all whitespace-pre-wrap text-foreground">
                  {attempt.responseBody}
                </pre>
              </details>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
