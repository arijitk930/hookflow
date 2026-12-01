"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import type { DeliveryAttemptDto, EventDeliveryDto, EventDetailDto } from "@hookflow/shared";
import { api, errorMessage } from "@/lib/api";
import { isOverdue, outcomeLabel, pollDelay, statusMeta } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Badge, Button, Card, ErrorMessage, Loading } from "@/components/ui";

export function EventDetail({ id }: { id: string }) {
  const load = useCallback(
    async (signal: AbortSignal) => {
      const event = await api<EventDetailDto>(`/events/${encodeURIComponent(id)}`, { signal });
      return { event, loadedAt: Date.now() };
    },
    [id]
  );
  const { data, error, settled, reload } = useResource(load);

  // Follows unfinished deliveries. Scheduled after each load, so requests never overlap
  useEffect(() => {
    if (!data) return;
    const delay = pollDelay(data.event.deliveries, data.loadedAt);
    if (delay === null) return;
    const timer = setTimeout(reload, delay);
    return () => clearTimeout(timer);
  }, [data, settled, reload]);

  const back = (
    <Link href="/events" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100">
      <ArrowLeft size={15} aria-hidden />
      All events
    </Link>
  );

  if (!data) {
    return (
      <>
        {back}
        {error ? <ErrorMessage onRetry={reload}>{error}</ErrorMessage> : <Loading />}
      </>
    );
  }

  const { event, loadedAt } = data;
  return (
    <>
      {back}
      <h1 className="font-mono text-2xl font-semibold break-all">{event.type}</h1>
      <p className="mt-2 text-sm break-all text-slate-400">
        {formatPreciseTime(event.createdAt)} · <span className="font-mono">{event.id}</span>
      </p>

      <div className="mt-6 space-y-4">
        {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}

        <h2 className="font-semibold">Deliveries</h2>
        {event.deliveries.length === 0 && (
          <Card className="p-5 text-sm text-slate-400">
            No active endpoint was subscribed to this event type, so nothing was sent.
          </Card>
        )}
        {event.deliveries.map((delivery) => (
          <Delivery key={delivery.id} delivery={delivery} loadedAt={loadedAt} onRetried={reload} />
        ))}

        <h2 className="pt-2 font-semibold">Payload</h2>
        <Card>
          <pre tabIndex={0} aria-label="Event payload" className="max-h-96 overflow-auto p-5 font-mono text-xs leading-5 text-slate-300">
            {JSON.stringify(event.payload, null, 2)}
          </pre>
        </Card>
      </div>
    </>
  );
}

function Delivery({
  delivery,
  loadedAt,
  onRetried,
}: {
  delivery: EventDeliveryDto;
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
            {delivery.endpointName}
          </h3>
          {delivery.endpointDeleted && <Badge tone="muted">Endpoint deleted</Badge>}
          <span role="status">
            <Badge tone={status.tone}>{status.label}</Badge>
          </span>
          <span className="text-sm text-slate-500 sm:ml-auto">
            {delivery.attemptCount} of {delivery.maxAttempts} attempts
          </span>
        </div>

        {delivery.lastError && delivery.status !== "SUCCEEDED" && (
          <p className="mt-3 text-sm break-words text-rose-300">{delivery.lastError}</p>
        )}
        {delivery.status === "RETRYING" && delivery.nextAttemptAt && (
          <p className="mt-2 text-sm text-slate-400">
            Next attempt: {formatPreciseTime(delivery.nextAttemptAt)}
          </p>
        )}
        {isOverdue(delivery, loadedAt) && (
          <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/6 p-3 text-sm text-amber-200">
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
          <p id={reasonId} className="text-sm text-slate-400">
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
    <div className="mt-4 border-t border-white/8 pt-2">
      {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
      {!attempts && !error && <Loading label="Loading attempts…" />}
      <ol aria-label="Attempts" className="divide-y divide-white/6">
        {attempts?.map((attempt) => (
          <li key={attempt.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-medium">Attempt {attempt.attemptNumber}</span>
              <Badge tone={attempt.outcome === "SUCCESS" ? "success" : "danger"}>
                {outcomeLabel[attempt.outcome]}
              </Badge>
              {attempt.statusCode !== null && (
                <span className="font-mono text-xs text-slate-300">HTTP {attempt.statusCode}</span>
              )}
              <span className="text-slate-400">{attempt.durationMs} ms</span>
              <span className="text-slate-500 sm:ml-auto">{formatPreciseTime(attempt.startedAt)}</span>
            </div>
            {attempt.errorMessage && (
              <p className="mt-1.5 break-words text-slate-400">{attempt.errorMessage}</p>
            )}
            {attempt.responseBody && (
              <details className="mt-2">
                <summary className="cursor-pointer text-violet-300">Response body</summary>
                {/* Untrusted text from the receiver: rendered as text, never as markup */}
                <pre tabIndex={0} className="mt-2 max-h-60 overflow-auto rounded-lg bg-[#0b1020] p-3 font-mono text-xs break-all whitespace-pre-wrap text-slate-300">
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
