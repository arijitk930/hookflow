"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ApiKeyCreatedDto, ApiKeyDto } from "@hookflow/shared";
import { ApiError, api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { SecretDialog } from "@/components/secret-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState, ErrorMessage, Loading } from "@/components/common/states";
import { Field } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";

const loadKeys = (signal: AbortSignal) => api<ApiKeyDto[]>("/api-keys", { signal });

export function ApiKeys() {
  const { data: keys, error, reload } = useResource(loadKeys);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState<ApiError | string>();
  const [rawKey, setRawKey] = useState<string>();
  const [revoking, setRevoking] = useState<ApiKeyDto>();

  // Next keeps hidden pages in memory; a raw key must not survive leaving this one
  useEffect(
    () => () => {
      setRawKey(undefined);
      setRevoking(undefined);
    },
    []
  );

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setCreateError(undefined);
    try {
      const created = await api<ApiKeyCreatedDto>("/api-keys", {
        method: "POST",
        body: { name: new FormData(form).get("name") },
      });
      form.reset();
      setRawKey(created.rawKey);
      reload();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const nameError = createError instanceof ApiError ? createError.field("name") : undefined;
  const formError = nameError
    ? undefined
    : typeof createError === "string"
      ? createError
      : createError?.message;

  return (
    <>
      <PageHeader title="Settings" description="API keys let your applications send events." />

      <div className="space-y-4">
        <Card className="p-5">
          <h2 className="font-semibold">Create an API key</h2>
          <form onSubmit={create} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <Field
                label="Key name"
                name="name"
                required
                maxLength={64}
                placeholder="Production server"
                error={nameError}
              />
            </div>
            <Button type="submit" busy={busy} className="sm:mt-6.5">
              Create key
            </Button>
          </form>
          {formError && (
            <div className="mt-4">
              <ErrorMessage>{formError}</ErrorMessage>
            </div>
          )}
        </Card>

        {error && <ErrorMessage onRetry={reload}>{error}</ErrorMessage>}
        {!keys && !error && <Loading />}

        {keys?.length === 0 && (
          <EmptyState title="No API keys yet">
            Create a key above, then use it to send events to HookFlow.
          </EmptyState>
        )}

        {/* relative: keeps the screen-reader-only heading inside the scroll area */}
        {!!keys?.length && (
          <Card className="relative overflow-x-auto">
            <table className="w-full min-w-140 text-left text-sm">
              <caption className="sr-only">Your API keys</caption>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  {["Name", "Key", "Created", "Last used", "Status"].map((heading) => (
                    <th key={heading} scope="col" className="px-5 py-3 font-medium">
                      {heading}
                    </th>
                  ))}
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.map((key) => (
                  <tr key={key.id}>
                    <th scope="row" className="px-5 py-4 font-medium break-all">
                      {key.name}
                    </th>
                    <td className="px-5 py-4 font-mono text-xs whitespace-nowrap text-muted-foreground">
                      {key.prefix}…
                    </td>
                    <td className="px-5 py-4 text-muted-foreground">{formatDateTime(key.createdAt)}</td>
                    <td className="px-5 py-4 text-muted-foreground">{formatDateTime(key.lastUsedAt)}</td>
                    <td className="px-5 py-4">
                      <Badge variant={key.revokedAt ? "muted" : "success"}>
                        {key.revokedAt ? "Revoked" : "Active"}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {!key.revokedAt && (
                        <Button variant="ghost" onClick={() => setRevoking(key)}>
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>

      {rawKey && (
        <SecretDialog
          title="Your new API key"
          label="Send it as: Authorization: Bearer <key>"
          secret={rawKey}
          onDone={() => setRawKey(undefined)}
        />
      )}

      {revoking && (
        <ConfirmDialog
          title="Revoke API key?"
          confirmLabel="Revoke key"
          onClose={() => setRevoking(undefined)}
          onConfirm={async () => {
            await api(`/api-keys/${revoking.id}`, { method: "DELETE" });
            setRevoking(undefined);
            reload();
          }}
        >
          Applications using <strong>{revoking.name}</strong> will immediately be unable to send
          events. This can&apos;t be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
