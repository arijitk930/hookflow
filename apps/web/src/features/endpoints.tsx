"use client";

import { routes } from "@/lib/routes";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Send } from "lucide-react";
import { toast } from "sonner";
import type { EndpointDto, EndpointWithSecretDto, TestDeliveryResponse } from "@hookflow/shared";
import { api, errorMessage } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { SecretDialog } from "@/components/secret-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState, ErrorMessage, Loading } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { EndpointForm } from "./endpoint-form";

const loadEndpoints = (signal: AbortSignal) => api<EndpointDto[]>("/endpoints", { signal });

type Dialog =
  | { kind: "create" }
  | { kind: "edit" | "delete" | "rotate"; endpoint: EndpointDto }
  | { kind: "secret"; secret: string };

export function Endpoints() {
  const { data: endpoints, error, reload } = useResource(loadEndpoints);
  const [dialog, setDialog] = useState<Dialog>();
  const [toggling, setToggling] = useState<string>();
  const [testing, setTesting] = useState<string>();
  const router = useRouter();
  const [actionError, setActionError] = useState<string>();

  // Next keeps hidden pages in memory; a secret must not survive leaving this one
  useEffect(() => () => setDialog(undefined), []);

  const close = () => setDialog(undefined);

  async function sendTest(endpoint: EndpointDto) {
    setTesting(endpoint.id);
    setActionError(undefined);
    try {
      const { eventId } = await api<TestDeliveryResponse>(`/endpoints/${endpoint.id}/test`, {
        method: "POST",
      });
      toast.success("Test delivery queued");
      router.push(routes.event(eventId));
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setTesting(undefined);
    }
  }

  async function toggle(endpoint: EndpointDto) {
    setToggling(endpoint.id);
    setActionError(undefined);
    try {
      await api(`/endpoints/${endpoint.id}`, {
        method: "PATCH",
        body: { isActive: !endpoint.isActive },
      });
      toast.success(endpoint.isActive ? "Endpoint paused" : "Endpoint resumed");
      reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setToggling(undefined);
    }
  }

  const createButton = (
    <Button onClick={() => setDialog({ kind: "create" })}>
      <Plus size={16} aria-hidden />
      Create endpoint
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Endpoints"
        description="Destinations that receive your events."
        action={endpoints?.length ? createButton : undefined}
      />

      <div className="space-y-4">
        {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
        {actionError && <ErrorMessage>{actionError}</ErrorMessage>}
        {!endpoints && !error && <Loading />}

        {endpoints?.length === 0 && (
          <EmptyState title="No endpoints yet" action={createButton}>
            Add the URL that should receive webhooks and choose which event types it subscribes to.
          </EmptyState>
        )}

        {endpoints?.map((endpoint) => (
          <Card key={endpoint.id} className="p-5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
            <article aria-label={endpoint.name}>
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold break-all">{endpoint.name}</h2>
                    <Badge variant={endpoint.isActive ? "success" : "muted"}>
                      {endpoint.isActive ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="mt-2 font-mono text-sm break-all text-muted-foreground">{endpoint.url}</p>
                </div>
                <Button
                  className="shrink-0"
                  onClick={() => sendTest(endpoint)}
                  busy={testing === endpoint.id}
                  disabled={!endpoint.isActive}
                  title={endpoint.isActive ? undefined : "Resume the endpoint to send a test"}
                >
                  <Send size={15} aria-hidden />
                  Send test
                </Button>
              </div>
              <ul aria-label="Subscribed event types" className="mt-3 flex flex-wrap gap-2">
                {endpoint.eventTypes.map((type) => (
                  <li key={type} className="rounded-md bg-accent px-2 py-1 font-mono text-xs text-link">
                    {type}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
                <Button variant="secondary" onClick={() => setDialog({ kind: "edit", endpoint })}>
                  Edit
                </Button>
                <Button variant="secondary" onClick={() => toggle(endpoint)} busy={toggling === endpoint.id}>
                  {endpoint.isActive ? "Pause" : "Resume"}
                </Button>
                <Button variant="secondary" onClick={() => setDialog({ kind: "rotate", endpoint })}>
                  Rotate secret
                </Button>
                <Button variant="ghost" className="sm:ml-auto" onClick={() => setDialog({ kind: "delete", endpoint })}>
                  Delete
                </Button>
              </div>
            </article>
          </Card>
        ))}
      </div>

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <EndpointForm
          endpoint={dialog.kind === "edit" ? dialog.endpoint : undefined}
          onClose={close}
          onSaved={(secret) => {
            if (dialog.kind === "edit") toast.success("Endpoint updated");
            setDialog(secret ? { kind: "secret", secret } : undefined);
            reload();
          }}
        />
      )}

      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title="Delete endpoint?"
          confirmLabel="Delete endpoint"
          onClose={close}
          onConfirm={async () => {
            await api(`/endpoints/${dialog.endpoint.id}`, { method: "DELETE" });
            toast.success("Endpoint deleted");
            close();
            reload();
          }}
        >
          <strong>{dialog.endpoint.name}</strong> will stop receiving events and its signing secret
          is discarded. Past delivery history is kept. This can&apos;t be undone.
        </ConfirmDialog>
      )}

      {dialog?.kind === "rotate" && (
        <ConfirmDialog
          title="Rotate signing secret?"
          confirmLabel="Rotate secret"
          onClose={close}
          onConfirm={async () => {
            const rotated = await api<EndpointWithSecretDto>(
              `/endpoints/${dialog.endpoint.id}/rotate-secret`,
              { method: "POST" }
            );
            setDialog({ kind: "secret", secret: rotated.signingSecret });
            reload();
          }}
        >
          The current secret for <strong>{dialog.endpoint.name}</strong> stops working immediately.
          Your receiver will reject deliveries until you give it the new one.
        </ConfirmDialog>
      )}

      {dialog?.kind === "secret" && (
        <SecretDialog
          title="Signing secret"
          label="Your receiver uses this to verify that requests come from HookFlow."
          secret={dialog.secret}
          onDone={close}
        />
      )}
    </>
  );
}
