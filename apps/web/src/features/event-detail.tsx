"use client";

import { routes } from "@/lib/routes";
import { useCallback, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { EventDetailDto } from "@hookflow/shared";
import { api } from "@/lib/api";
import { pollDelay } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { Card } from "@/components/ui/card";
import { ErrorMessage, Loading } from "@/components/common/states";
import { DeliveryCard, Payload } from "./delivery-card";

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
    <Link href={routes.events} className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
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
      <p className="mt-2 text-sm break-all text-muted-foreground">
        {formatPreciseTime(event.createdAt)} · <span className="font-mono">{event.id}</span>
      </p>

      <div className="mt-6 space-y-4">
        {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}

        <h2 className="font-semibold">Deliveries</h2>
        {event.deliveries.length === 0 && (
          <Card className="p-5 text-sm text-muted-foreground">
            No active endpoint was subscribed to this event type, so nothing was sent.
          </Card>
        )}
        {event.deliveries.map((delivery) => (
          <DeliveryCard
            key={delivery.id}
            delivery={delivery}
            title={
              <Link href={routes.delivery(delivery.id)} className="hover:text-link hover:underline">
                {delivery.endpointName}
              </Link>
            }
            loadedAt={loadedAt}
            onRetried={reload}
          />
        ))}

        <h2 className="pt-2 font-semibold">Payload</h2>
        <Payload payload={event.payload} />
      </div>
    </>
  );
}
