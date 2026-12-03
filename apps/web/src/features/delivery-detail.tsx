"use client";

import { routes } from "@/lib/routes";
import { useCallback, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { DeliveryDetailDto } from "@hookflow/shared";
import { api } from "@/lib/api";
import { pollDelay } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { ErrorMessage, Loading } from "@/components/common/states";
import { DeliveryCard, Payload } from "./delivery-card";

export function DeliveryDetail({ id }: { id: string }) {
  const load = useCallback(
    async (signal: AbortSignal) => {
      const delivery = await api<DeliveryDetailDto>(`/deliveries/${encodeURIComponent(id)}`, {
        signal,
      });
      return { delivery, loadedAt: Date.now() };
    },
    [id]
  );
  const { data, error, settled, reload } = useResource(load);

  // Follows an unfinished delivery. Scheduled after each load, so requests never overlap
  useEffect(() => {
    if (!data) return;
    const delay = pollDelay([data.delivery], data.loadedAt);
    if (delay === null) return;
    const timer = setTimeout(reload, delay);
    return () => clearTimeout(timer);
  }, [data, settled, reload]);

  const back = (
    <Link href={routes.deliveries} className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={15} aria-hidden />
      All deliveries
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

  const { delivery, loadedAt } = data;
  return (
    <>
      {back}
      <h1 className="font-mono text-2xl font-semibold break-all">{delivery.eventType}</h1>
      <p className="mt-2 text-sm break-all text-muted-foreground">
        {formatPreciseTime(delivery.createdAt)} · <span className="font-mono">{delivery.id}</span>
      </p>
      <p className="mt-2 text-sm">
        <Link href={routes.event(delivery.eventId)} className="text-link hover:underline">
          View the event and its other deliveries
        </Link>
      </p>

      <div className="mt-6 space-y-4">
        {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
        <DeliveryCard
          delivery={delivery}
          title={delivery.endpointName}
          loadedAt={loadedAt}
          onRetried={reload}
        />
        <h2 className="pt-2 font-semibold">Payload</h2>
        <Payload payload={delivery.payload} />
      </div>
    </>
  );
}
