"use client";

import { routes } from "@/lib/routes";
import { useCallback, useState, type FormEvent } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type { EventSummaryDto } from "@hookflow/shared";
import { formatPreciseTime } from "@/lib/format";
import { usePagedList } from "@/lib/use-paged-list";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorMessage, LoadMore, Loading } from "@/components/common/states";
import { Field } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";

function eventsPath(type: string, cursor?: string): string {
  const query = new URLSearchParams();
  if (type) query.set("type", type);
  if (cursor) query.set("cursor", cursor);
  return `/events?${query}`;
}

export function Events() {
  const [type, setType] = useState("");
  // Bumped to reload from the first page
  const [version, setVersion] = useState(0);

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setType(String(new FormData(event.currentTarget).get("type")).trim());
    setVersion((v) => v + 1);
  }

  return (
    <>
      <PageHeader
        title="Events"
        description="Everything sent to HookFlow, newest first."
        action={
          <Button variant="secondary" onClick={() => setVersion((v) => v + 1)}>
            <RefreshCw size={15} aria-hidden />
            Refresh
          </Button>
        }
      />
      <form onSubmit={filter} className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:w-72">
          <Field
            label="Event type"
            name="type"
            maxLength={128}
            placeholder="order.created"
            pattern="\s*([a-z0-9_\-]+(\.[a-z0-9_\-]+)*)?\s*"
            title="Lowercase words joined by dots, such as order.created"
          />
        </div>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      <EventList key={`${version}:${type}`} type={type} />
    </>
  );
}

function EventList({ type }: { type: string }) {
  const path = useCallback((cursor?: string) => eventsPath(type, cursor), [type]);
  const { items, error, reload, hasMore, loadMore, loadingMore, moreError } =
    usePagedList<EventSummaryDto>(path);

  if (!items) return error ? <ErrorMessage onRetry={reload}>{error}</ErrorMessage> : <Loading />;

  if (items.length === 0) {
    return (
      <EmptyState title={type ? "No matching events" : "No events yet"}>
        {type ? (
          <>No events have the type {type}.</>
        ) : (
          <>
            Use <strong>Send test</strong> on an{" "}
            <Link href={routes.endpoints} className="text-link hover:underline">
              endpoint
            </Link>
            , or send one with an API key.
          </>
        )}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
      <Card>
        <ul className="divide-y divide-border">
          {items.map((event) => (
            <li key={event.id} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
              <Link
                href={routes.event(event.id)}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-muted/40"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-sm break-all">{event.type}</span>
                  <span className="mt-1 block font-mono text-xs break-all text-muted-foreground">{event.id}</span>
                </span>
                <span className="text-sm text-muted-foreground">
                  {event.deliveryCount} {event.deliveryCount === 1 ? "delivery" : "deliveries"}
                </span>
                <span className="text-sm text-muted-foreground">{formatPreciseTime(event.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <LoadMore show={hasMore} busy={loadingMore} error={moreError} onClick={loadMore} />
    </div>
  );
}
