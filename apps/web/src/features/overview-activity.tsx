import Link from "next/link";
import { ArrowRight, ChevronRight, KeyRound, Play, Plus, Send } from "lucide-react";
import type { DeliverySummaryDto } from "@hookflow/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { statusMeta } from "@/lib/delivery";
import { formatPreciseTime } from "@/lib/format";
import { formatDuration } from "@/lib/overview";
import { routes } from "@/lib/routes";

export function RecentDeliveries({ deliveries }: { deliveries: DeliverySummaryDto[] }) {
  return (
    <Card className="@container min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div>
          <h2 className="font-semibold tracking-tight">Recent deliveries</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Latest across all dates and endpoints.</p>
        </div>
        <Button asChild size="sm" variant="outline" className="text-link">
          <Link href={routes.deliveries}>View all deliveries <ArrowRight aria-hidden /></Link>
        </Button>
      </div>
      {deliveries.length === 0 ? (
        <div className="grid min-h-44 place-content-center justify-items-center gap-2 border-t px-4 text-center">
          <span className="grid size-9 place-items-center rounded-lg bg-accent text-link">
            <Send aria-hidden className="size-4" />
          </span>
          <p className="text-sm font-medium">No deliveries yet</p>
          <p className="text-xs text-muted-foreground">Your first test delivery will appear here.</p>
        </div>
      ) : (
        <>
          <div className="hidden @min-[34rem]:block">
            <Table aria-label="Recent deliveries" className="table-fixed text-xs">
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead scope="col" className="w-[13%] pl-4">ID</TableHead>
                  <TableHead scope="col" className="w-[17%]">Endpoint</TableHead>
                  <TableHead scope="col" className="w-[20%]">Event</TableHead>
                  <TableHead scope="col" className="w-[17%]">Status</TableHead>
                  <TableHead scope="col" className="w-[13%]">Response</TableHead>
                  <TableHead scope="col" className="w-[20%] pr-4">Received</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deliveries.map((delivery) => (
                  <TableRow key={delivery.id}>
                    <TableCell className="pl-4">
                      <Link
                        href={routes.delivery(delivery.id)}
                        aria-label={`View delivery ${delivery.id}`}
                        title={delivery.id}
                        className="block truncate font-mono text-link hover:underline"
                      >
                        {delivery.id.length > 10 ? `…${delivery.id.slice(-7)}` : delivery.id}
                      </Link>
                    </TableCell>
                    <TableCell className="truncate" title={delivery.endpointName}>
                      {delivery.endpointName}{delivery.endpointDeleted && " (deleted)"}
                    </TableCell>
                    <TableCell className="truncate font-mono" title={delivery.eventType}>{delivery.eventType}</TableCell>
                    <TableCell><Outcome delivery={delivery} /></TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {formatDuration(delivery.lastResponseMs ?? null)}
                    </TableCell>
                    <TableCell className="pr-4 whitespace-normal text-muted-foreground">
                      <time dateTime={delivery.createdAt}>{formatPreciseTime(delivery.createdAt)}</time>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul aria-label="Recent deliveries" className="divide-y border-t @min-[34rem]:hidden">
            {deliveries.map((delivery) => (
              <li key={delivery.id}>
                <Link href={routes.delivery(delivery.id)} className="block px-4 py-3 hover:bg-muted/40">
                  <span className="flex flex-wrap items-start justify-between gap-2">
                    <span className="font-mono text-sm break-all">{delivery.eventType}</span>
                    <Outcome delivery={delivery} />
                  </span>
                  <span className="mt-1 block text-xs break-words text-muted-foreground">
                    {delivery.endpointName}{delivery.endpointDeleted && " (deleted)"}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <time dateTime={delivery.createdAt}>{formatPreciseTime(delivery.createdAt)}</time>
                    {delivery.lastResponseMs != null && <span>{formatDuration(delivery.lastResponseMs)} response</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Outcome({ delivery }: { delivery: DeliverySummaryDto }) {
  const { tone, label } = statusMeta[delivery.status];
  return <Badge variant={tone}>{label}</Badge>;
}

export function QuickActions({ hasActiveEndpoint }: { hasActiveEndpoint: boolean }) {
  const actions = [
    { label: "Add an endpoint", description: "Receive webhooks at a new URL", icon: Plus, href: routes.endpoints },
    {
      label: "Send a test delivery",
      description: hasActiveEndpoint ? "Check that your receiver works" : "Add or resume an endpoint first",
      icon: Play,
      href: routes.endpoints,
    },
    { label: "Create an API key", description: "Authenticate your application", icon: KeyRound, href: routes.settings },
  ];

  return (
    <Card className="min-w-0 p-4">
      <h2 className="font-semibold tracking-tight">Quick actions</h2>
      <ul className="mt-3 grid gap-2">
        {actions.map(({ label, description, icon: Icon, href }) => (
          <li key={label}>
            <Link
              href={href}
              className="flex items-center gap-3 rounded-xl border px-3 py-2.5 hover:border-primary/40 hover:bg-accent/40 motion-safe:transition-colors"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-link">
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
              </span>
              <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
