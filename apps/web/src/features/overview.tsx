"use client";

import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import type { ApiKeyDto, EndpointDto, EventSummaryDto, Page } from "@hookflow/shared";
import { api } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { Card, ErrorMessage, Loading, PageHeader } from "@/components/ui";

const loadSetup = async (signal: AbortSignal) => {
  const [endpoints, keys, events] = await Promise.all([
    api<EndpointDto[]>("/endpoints", { signal }),
    api<ApiKeyDto[]>("/api-keys", { signal }),
    api<Page<EventSummaryDto>>("/events?limit=1", { signal }),
  ]);
  return {
    activeEndpoints: endpoints.filter((e) => e.isActive).length,
    activeKeys: keys.filter((k) => !k.revokedAt).length,
    hasEvents: events.items.length > 0,
  };
};

export function Overview() {
  const { data, error, reload } = useResource(loadSetup);

  return (
    <>
      <PageHeader title="Overview" description="Get your first webhook delivered." />
      {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
      {!data && !error && <Loading />}
      {data && (
        <ol className="space-y-4">
          <Step
            done={data.activeEndpoints > 0}
            title="Add an endpoint"
            detail={`${data.activeEndpoints} active`}
            href="/endpoints"
            link="Manage endpoints"
          >
            Choose the URL that receives webhooks and the event types it subscribes to.
          </Step>
          <Step
            done={data.hasEvents}
            title="Send a test delivery"
            detail={data.hasEvents ? "Events received" : "No events yet"}
            href={data.hasEvents ? "/events" : "/endpoints"}
            link={data.hasEvents ? "View events" : "Send a test from an endpoint"}
          >
            Check that your receiver gets the request and verifies its signature.
          </Step>
          <Step
            done={data.activeKeys > 0}
            title="Create an API key"
            detail={`${data.activeKeys} active`}
            href="/settings"
            link="Manage API keys"
          >
            Your application uses it to send events.
          </Step>
        </ol>
      )}
      <p className="mt-8 text-sm text-slate-500">
        A delivery log across all events and charts aren&apos;t in the dashboard yet.
      </p>
    </>
  );
}

function Step({
  done,
  title,
  detail,
  href,
  link,
  children,
}: {
  done: boolean;
  title: string;
  detail: string;
  href: string;
  link: string;
  children: React.ReactNode;
}) {
  const Icon = done ? CheckCircle2 : Circle;
  return (
    <li>
      <Card className="flex gap-4 p-5">
        <Icon
          size={22}
          aria-label={done ? "Done" : "To do"}
          role="img"
          className={`mt-0.5 shrink-0 ${done ? "text-emerald-400" : "text-slate-600"}`}
        />
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-slate-400">{children}</p>
          <p className="mt-3 text-sm">
            <span className="text-slate-500">{detail} · </span>
            <Link href={href} className="font-medium text-violet-300 hover:underline">
              {link}
            </Link>
          </p>
        </div>
      </Card>
    </li>
  );
}
