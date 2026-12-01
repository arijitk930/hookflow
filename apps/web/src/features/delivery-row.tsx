import Link from "next/link";
import type { DeliverySummaryDto } from "@hookflow/shared";
import { statusMeta } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { Badge } from "@/components/ui";

/** One line of a list of deliveries, linking to its detail. */
export function DeliveryRow({ delivery }: { delivery: DeliverySummaryDto }) {
  return (
    <li>
      <Link
        href={`/deliveries/${delivery.id}`}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-white/3"
      >
        {/* Its own line on a phone, so names aren't squeezed into fragments */}
        <span className="w-full min-w-0 sm:w-auto sm:flex-1">
          <span className="block font-mono text-sm break-all">{delivery.eventType}</span>
          <span className="mt-1 block text-xs break-all text-slate-500">
            to {delivery.endpointName}
            {delivery.endpointDeleted && " (deleted)"}
          </span>
        </span>
        <Badge tone={statusMeta[delivery.status].tone}>{statusMeta[delivery.status].label}</Badge>
        <span className="text-sm text-slate-400">
          {delivery.attemptCount} of {delivery.maxAttempts} attempts
        </span>
        <span className="w-20 font-mono text-xs text-slate-300">
          {delivery.lastStatusCode !== null && `HTTP ${delivery.lastStatusCode}`}
        </span>
        <span className="text-sm text-slate-500">{formatPreciseTime(delivery.createdAt)}</span>
      </Link>
    </li>
  );
}
