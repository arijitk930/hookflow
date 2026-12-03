"use client";

import { useState, type FormEvent } from "react";
import type { EndpointDto, EndpointWithSecretDto } from "@hookflow/shared";
import { ApiError, api, errorMessage } from "@/lib/api";
import { parseEventTypes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/common/states";
import { Field } from "@/components/common/form-field";
import { Modal } from "@/components/common/modal";

/** Creates an endpoint, or edits `endpoint` when given. */
export function EndpointForm({
  endpoint,
  onSaved,
  onClose,
}: {
  endpoint?: EndpointDto;
  /** `secret` is present only for a newly created endpoint. */
  onSaved: (secret?: string) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      name: String(form.get("name")),
      url: String(form.get("url")),
      eventTypes: parseEventTypes(String(form.get("eventTypes"))),
    };
    setBusy(true);
    setError(undefined);
    try {
      if (endpoint) {
        await api(`/endpoints/${endpoint.id}`, { method: "PATCH", body });
        onSaved();
      } else {
        const created = await api<EndpointWithSecretDto>("/endpoints", { method: "POST", body });
        onSaved(created.signingSecret);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err : errorMessage(err));
      setBusy(false);
    }
  }

  const apiError = error instanceof ApiError ? error : undefined;
  const fieldErrors = {
    name: apiError?.field("name"),
    url: apiError?.field("url"),
    eventTypes: apiError?.field("eventTypes"),
  };
  const formError = Object.values(fieldErrors).some(Boolean)
    ? undefined
    : typeof error === "string"
      ? error
      : error?.message;

  return (
    <Modal title={endpoint ? "Edit endpoint" : "Create endpoint"} onClose={busy ? undefined : onClose}>
      <form onSubmit={submit} className="space-y-4">
        {formError && <ErrorMessage>{formError}</ErrorMessage>}
        <Field
          label="Name"
          name="name"
          required
          maxLength={100}
          defaultValue={endpoint?.name}
          placeholder="Order service"
          error={fieldErrors.name}
        />
        <Field
          label="Destination URL"
          name="url"
          type="url"
          required
          maxLength={2048}
          defaultValue={endpoint?.url}
          placeholder="https://example.com/webhooks"
          hint="Where HookFlow sends the signed POST requests."
          error={fieldErrors.url}
        />
        <Field
          label="Event types"
          name="eventTypes"
          required
          defaultValue={endpoint?.eventTypes.join(", ")}
          placeholder="order.created, order.paid"
          hint="Separate with commas. Lowercase words joined by dots."
          error={fieldErrors.eventTypes}
        />
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            {endpoint ? "Save changes" : "Create endpoint"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
