import { routes } from "@/lib/routes";
import Link from "next/link";
import type { DeliverySummaryDto } from "@hookflow/shared";
import { statusMeta } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Shows aligned columns on wide screens and stacked details on smaller screens. */
export function DeliveryList({ deliveries, label }: { deliveries: DeliverySummaryDto[]; label: string }) {
  return (
    <Card className="min-w-0">
      <ul aria-label={label} className="divide-y divide-border lg:hidden">
        {deliveries.map((delivery) => (
          <li key={delivery.id} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
            <Link
              href={routes.delivery(delivery.id)}
              className="block space-y-2 px-5 py-4 hover:bg-muted/40"
            >
              <DeliveryName delivery={delivery} />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                <DeliveryStatus status={delivery.status} />
                <span>{delivery.attemptCount} of {delivery.maxAttempts} attempts</span>
                {delivery.lastStatusCode !== null && <span>HTTP {delivery.lastStatusCode}</span>}
                <span>{formatPreciseTime(delivery.createdAt)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden lg:block">
        <Table aria-label={label} className="table-fixed">
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead scope="col" className="w-[36%] pl-5">Event and endpoint</TableHead>
              <TableHead scope="col" className="w-[16%]">Status</TableHead>
              <TableHead scope="col" className="w-[12%]">Attempts</TableHead>
              <TableHead scope="col" className="w-[12%]">HTTP</TableHead>
              <TableHead scope="col" className="pr-5">Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deliveries.map((delivery) => (
              <TableRow key={delivery.id} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
                <TableCell className="py-3 pl-5 whitespace-normal">
                  <Link href={routes.delivery(delivery.id)} className="block hover:text-link hover:underline">
                    <DeliveryName delivery={delivery} />
                  </Link>
                </TableCell>
                <TableCell><DeliveryStatus status={delivery.status} /></TableCell>
                <TableCell className="text-muted-foreground">
                  {delivery.attemptCount} of {delivery.maxAttempts}
                </TableCell>
                <TableCell className="font-mono text-xs">{delivery.lastStatusCode ?? "—"}</TableCell>
                <TableCell className="pr-5 whitespace-normal text-muted-foreground">
                  {formatPreciseTime(delivery.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

function DeliveryName({ delivery }: { delivery: DeliverySummaryDto }) {
  return (
    <>
      <span className="block font-mono text-sm break-all">{delivery.eventType}</span>
      <span className="mt-1 block text-xs break-words text-muted-foreground">
        to {delivery.endpointName}
        {delivery.endpointDeleted && " (deleted)"}
      </span>
    </>
  );
}

function DeliveryStatus({ status }: { status: DeliverySummaryDto["status"] }) {
  return <Badge variant={statusMeta[status].tone}>{statusMeta[status].label}</Badge>;
}
