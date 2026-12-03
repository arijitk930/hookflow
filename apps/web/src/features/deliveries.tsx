"use client";

import { routes } from "@/lib/routes";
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
import { usePagedList } from "@/lib/use-paged-list";
import { useResource } from "@/lib/use-resource";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorMessage, LoadMore, Loading } from "@/components/common/states";
import { Field, SelectField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { DeliveryRow } from "./delivery-row";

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
    router.push(next ? `${routes.deliveries}?${next}` : routes.deliveries);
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
          <Link href={routes.deliveries} className="py-2 text-sm text-link hover:underline">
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
            <Link href={routes.endpoints} className="text-link hover:underline">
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
        <ul aria-label="Deliveries" className="divide-y divide-border">
          {items.map((delivery) => (
            <DeliveryRow key={delivery.id} delivery={delivery} />
          ))}
        </ul>
      </Card>
      <LoadMore show={hasMore} busy={loadingMore} error={moreError} onClick={loadMore} />
    </div>
  );
}
