import { routes } from "@/lib/routes";
import Link from "next/link";
import type { DeliverySummaryDto } from "@hookflow/shared";
import { statusMeta } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

/** One line of a list of deliveries, linking to its detail. */
export function DeliveryRow({ delivery }: { delivery: DeliverySummaryDto }) {
  return (
    <li>
      <Link
        href={routes.delivery(delivery.id)}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-muted/40"
      >
        {/* Its own line on a phone, so names aren't squeezed into fragments */}
        <span className="w-full min-w-0 sm:w-auto sm:flex-1">
          <span className="block font-mono text-sm break-all">{delivery.eventType}</span>
          <span className="mt-1 block text-xs break-all text-muted-foreground">
            to {delivery.endpointName}
            {delivery.endpointDeleted && " (deleted)"}
          </span>
        </span>
        <Badge variant={statusMeta[delivery.status].tone}>{statusMeta[delivery.status].label}</Badge>
        <span className="text-sm text-muted-foreground">
          {delivery.attemptCount} of {delivery.maxAttempts} attempts
        </span>
        <span className="w-20 font-mono text-xs text-foreground">
          {delivery.lastStatusCode !== null && `HTTP ${delivery.lastStatusCode}`}
        </span>
        <span className="text-sm text-muted-foreground">{formatPreciseTime(delivery.createdAt)}</span>
      </Link>
    </li>
  );
}
