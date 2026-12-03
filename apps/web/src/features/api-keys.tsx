"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { ApiKeyCreatedDto, ApiKeyDto } from "@hookflow/shared";
import { ApiError, api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { SecretDialog } from "@/components/secret-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState, ErrorMessage, Loading } from "@/components/common/states";
import { Field } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";

const loadKeys = (signal: AbortSignal) =>
  api<ApiKeyDto[]>("/api-keys", { signal });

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
    [],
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

  const nameError =
    createError instanceof ApiError ? createError.field("name") : undefined;
  const formError = nameError
    ? undefined
    : typeof createError === "string"
      ? createError
      : createError?.message;

  return (
    <>
      <PageHeader
        title="Settings"
        description="API keys let your applications send events."
      />

      <div className="space-y-4">
        <Card className="p-5">
          <h2 className="font-semibold">Create an API key</h2>
          <form
            onSubmit={create}
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start"
          >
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

        {!!keys?.length && (
          <Card className="min-w-0">
            <ul aria-label="Your API keys" className="divide-y lg:hidden">
              {keys.map((key) => (
                <li
                  key={key.id}
                  className="p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium break-all">{key.name}</p>
                    <KeyStatus revokedAt={key.revokedAt} />
                  </div>
                  <code className="mt-1 block font-mono text-xs break-all text-muted-foreground">
                    {key.prefix}…
                  </code>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Created</dt>
                      <dd className="mt-1">{formatDateTime(key.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Last used
                      </dt>
                      <dd className="mt-1">{formatDateTime(key.lastUsedAt)}</dd>
                    </div>
                  </dl>
                  {!key.revokedAt && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => setRevoking(key)}
                    >
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <div className="hidden lg:block">
              <Table aria-label="Your API keys">
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    {["Name", "Key", "Created", "Last used", "Status"].map(
                      (heading) => (
                        <TableHead key={heading} scope="col" className="px-4">
                          {heading}
                        </TableHead>
                      ),
                    )}
                    <TableHead scope="col" className="px-4">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {keys.map((key) => (
                    <TableRow
                      key={key.id}
                      className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
                    >
                      <TableHead
                        scope="row"
                        className="px-4 py-3 break-all whitespace-normal"
                      >
                        {key.name}
                      </TableHead>
                      <TableCell className="px-4 font-mono text-xs text-muted-foreground">
                        {key.prefix}…
                      </TableCell>
                      <TableCell className="px-4 whitespace-normal text-muted-foreground">
                        {formatDateTime(key.createdAt)}
                      </TableCell>
                      <TableCell className="px-4 whitespace-normal text-muted-foreground">
                        {formatDateTime(key.lastUsedAt)}
                      </TableCell>
                      <TableCell className="px-4">
                        <KeyStatus revokedAt={key.revokedAt} />
                      </TableCell>
                      <TableCell className="px-4 text-right">
                        {!key.revokedAt && (
                          <Button
                            variant="ghost"
                            onClick={() => setRevoking(key)}
                          >
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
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
            toast.success("API key revoked");
            setRevoking(undefined);
            reload();
          }}
        >
          Applications using <strong>{revoking.name}</strong> will immediately
          be unable to send events. This can&apos;t be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

function KeyStatus({ revokedAt }: { revokedAt: ApiKeyDto["revokedAt"] }) {
  return (
    <Badge variant={revokedAt ? "muted" : "success"}>
      {revokedAt ? "Revoked" : "Active"}
    </Badge>
  );
}
