"use client";

import { Suspense, useCallback, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import type { DeliverySummaryDto, EndpointDto } from "@hookflow/shared";
import { api } from "@/lib/api";
import { statusMeta } from "@/lib/delivery";
import {
  deliveriesPath,
  EVENT_TYPE_PATTERN,
  filterQuery,
  parseDeliveryFilters,
  type DeliveryFilters,
} from "@/lib/delivery-filters";
import { formatPreciseTime } from "@/lib/format";
import { usePagedList } from "@/lib/use-paged-list";
import { useResource } from "@/lib/use-resource";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  LoadMore,
  Loading,
  PageHeader,
  SelectField,
} from "@/components/ui";

export function Deliveries() {
  // Bumped to reload from the first page
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  return (
    <>
      <PageHeader
        title="Deliveries"
        description="Every attempt to reach an endpoint, newest event first."
        action={
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw size={15} aria-hidden />
            Refresh
          </Button>
        }
      />
      {/* The filters come from the address, which is only known in the browser */}
      <Suspense fallback={<Loading />}>
        <Filtered version={version} onApply={refresh} />
      </Suspense>
    </>
  );
}

function Filtered({ version, onApply }: { version: number; onApply: () => void }) {
  const filters = parseDeliveryFilters(useSearchParams());
  const query = filterQuery(filters);

  return (
    <>
      {/* Remounted when the address changes, so Back also restores the fields */}
      <FilterForm key={query} filters={filters} onApply={onApply} />
      <DeliveryList key={`${version}:${query}`} query={query} />
    </>
  );
}

const loadEndpoints = (signal: AbortSignal) => api<EndpointDto[]>("/endpoints", { signal });

function FilterForm({ filters, onApply }: { filters: DeliveryFilters; onApply: () => void }) {
  const router = useRouter();
  const endpoints = useResource(loadEndpoints);
  const [from, setFrom] = useState(filters.from ?? "");
  const [to, setTo] = useState(filters.to ?? "");
  const [endpointId, setEndpointId] = useState(filters.endpointId ?? "");
  const listed = endpoints.data?.some((e) => e.id === endpointId);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const next = filterQuery(
      parseDeliveryFilters(
        new URLSearchParams(
          ["status", "endpointId", "type", "from", "to"].map((name) => [name, value(name)])
        )
      )
    );
    router.push(next ? `/deliveries?${next}` : "/deliveries");
    onApply();
  }

  return (
    <form onSubmit={apply} aria-label="Filters" className="mb-4 grid gap-3 sm:grid-cols-3">
      <SelectField label="Status" name="status" defaultValue={filters.status ?? ""}>
        <option value="">Any status</option>
        {Object.entries(statusMeta).map(([value, { label }]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Endpoint"
        name="endpointId"
        value={endpointId}
        onChange={(e) => setEndpointId(e.target.value)}
      >
        <option value="">Any endpoint</option>
        {endpointId && !listed && (
          <option key={endpointId} value={endpointId}>
            {endpoints.data ? "Deleted or unknown endpoint" : "Loading…"}
          </option>
        )}
        {endpoints.data?.map((endpoint) => (
          <option key={endpoint.id} value={endpoint.id}>
            {endpoint.name}
          </option>
        ))}
      </SelectField>
      <Field
        label="Event type"
        name="type"
        defaultValue={filters.type ?? ""}
        maxLength={128}
        placeholder="order.created"
        pattern={`\\s*(${EVENT_TYPE_PATTERN})?\\s*`}
        title="Lowercase words joined by dots, such as order.created"
      />
      {/* Each date limits the other, so the browser refuses a reversed range */}
      <Field
        label="From date"
        name="from"
        type="date"
        value={from}
        max={to || undefined}
        onChange={(e) => setFrom(e.target.value)}
        style={{ colorScheme: "dark" }}
      />
      <Field
        label="To date"
        name="to"
        type="date"
        value={to}
        min={from || undefined}
        onChange={(e) => setTo(e.target.value)}
        style={{ colorScheme: "dark" }}
      />
      <div className="flex items-end gap-3">
        <Button type="submit" variant="secondary">
          Apply filters
        </Button>
        {filterQuery(filters) && (
          <Link href="/deliveries" className="py-2 text-sm text-violet-300 hover:underline">
            Clear
          </Link>
        )}
      </div>
      {endpoints.error && (
        <div className="sm:col-span-3">
          <ErrorMessage onRetry={endpoints.reload}>
            Endpoints could not be listed. {endpoints.error}
          </ErrorMessage>
        </div>
      )}
    </form>
  );
}

function DeliveryList({ query }: { query: string }) {
  const path = useCallback(
    (cursor?: string) =>
      deliveriesPath(parseDeliveryFilters(new URLSearchParams(query)), cursor),
    [query]
  );
  const { items, error, reload, hasMore, loadMore, loadingMore, moreError } =
    usePagedList<DeliverySummaryDto>(path);

  if (!items) return error ? <ErrorMessage onRetry={reload}>{error}</ErrorMessage> : <Loading />;

  if (items.length === 0) {
    return (
      <EmptyState title={query ? "No matching deliveries" : "No deliveries yet"}>
        {query ? (
          "Try different filters, or clear them."
        ) : (
          <>
            Use <strong>Send test</strong> on an{" "}
            <Link href="/endpoints" className="text-violet-300 hover:underline">
              endpoint
            </Link>
            , or send an event it subscribes to.
          </>
        )}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
      <Card>
        <ul aria-label="Deliveries" className="divide-y divide-white/6">
          {items.map((delivery) => (
            <li key={delivery.id}>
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
                <Badge tone={statusMeta[delivery.status].tone}>
                  {statusMeta[delivery.status].label}
                </Badge>
                <span className="text-sm text-slate-400">
                  {delivery.attemptCount} of {delivery.maxAttempts} attempts
                </span>
                <span className="w-20 font-mono text-xs text-slate-300">
                  {delivery.lastStatusCode !== null && `HTTP ${delivery.lastStatusCode}`}
                </span>
                <span className="text-sm text-slate-500">{formatPreciseTime(delivery.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <LoadMore show={hasMore} busy={loadingMore} error={moreError} onClick={loadMore} />
    </div>
  );
}
