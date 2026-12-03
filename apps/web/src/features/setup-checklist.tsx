"use client";

import { routes } from "@/lib/routes";
import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import type { ApiKeyDto, EndpointDto, EventSummaryDto, Page } from "@hookflow/shared";
import { api } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { Card } from "@/components/ui/card";
import { ErrorMessage, Loading } from "@/components/common/states";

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

/** What to do next, for an account that has not had a delivery yet. */
export function SetupChecklist() {
  const { data, error, reload } = useResource(loadSetup);

  return (
    <>
      {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
      {!data && !error && <Loading />}
      {data && (
        <ol className="space-y-4">
          <Step
            done={data.activeEndpoints > 0}
            title="Add an endpoint"
            detail={`${data.activeEndpoints} active`}
            href={routes.endpoints}
            link="Manage endpoints"
          >
            Choose the URL that receives webhooks and the event types it subscribes to.
          </Step>
          {/* This list is only shown before the first delivery */}
          <Step
            done={false}
            title="Send a test delivery"
            detail={data.hasEvents ? "No endpoint has received an event yet" : "No events yet"}
            href={routes.endpoints}
            link="Send a test from an endpoint"
          >
            Check that your receiver gets the request and verifies its signature.
          </Step>
          <Step
            done={data.activeKeys > 0}
            title="Create an API key"
            detail={`${data.activeKeys} active`}
            href={routes.settings}
            link="Manage API keys"
          >
            Your application uses it to send events.
          </Step>
        </ol>
      )}
      <p className="mt-8 text-sm text-muted-foreground">
        Statistics appear here after your first delivery.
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
          className={`mt-0.5 shrink-0 ${done ? "text-success" : "text-muted-foreground"}`}
        />
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{children}</p>
          <p className="mt-3 text-sm">
            <span className="text-muted-foreground">{detail} · </span>
            <Link href={href} className="font-medium text-link hover:underline">
              {link}
            </Link>
          </p>
        </div>
      </Card>
    </li>
  );
}
