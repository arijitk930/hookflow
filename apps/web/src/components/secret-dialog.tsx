"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/common/modal";

/** Shows a secret the API will never return again. Kept in memory only. */
export function SecretDialog({
  title,
  label,
  secret,
  onDone,
}: {
  title: string;
  label: string;
  secret: string;
  onDone: () => void;
}) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <Modal title={title}>
      <p className="text-sm text-warning">
        Copy it now. For security it is shown only once and can&apos;t be retrieved later.
      </p>
      <p className="mt-4 mb-1.5 text-sm font-medium text-foreground">{label}</p>
      <code className="block rounded-lg border border-border bg-background p-3 font-mono text-sm break-all select-all">
        {secret}
      </code>
      <p role="status" className="mt-2 min-h-5 text-xs text-muted-foreground">
        {copy === "copied" && "Copied to the clipboard."}
        {copy === "failed" && "Copying was blocked. Select the text and copy it yourself."}
      </p>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" onClick={copySecret}>
          {copy === "copied" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
          Copy
        </Button>
        <Button onClick={onDone}>I&apos;ve saved it</Button>
      </div>
    </Modal>
  );
}
