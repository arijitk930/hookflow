"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** A labelled input whose error or hint is announced with it. */
export function Field({
  label,
  error,
  hint,
  labelAction,
  inputAction,
  inputPrefix,
  className,
  ...props
}: ComponentProps<"input"> & {
  label: string;
  error?: string;
  hint?: string;
  labelAction?: ReactNode;
  inputAction?: ReactNode;
  inputPrefix?: ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      <div className="relative">
        <Input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          className={cn(inputAction && "pr-12", inputPrefix && "pl-10", className)}
          {...props}
        />
        {inputPrefix && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
            {inputPrefix}
          </span>
        )}
        {inputAction}
      </div>
      {note && (
        <p id={noteId} className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>
          {note}
        </p>
      )}
    </div>
  );
}

/** A labelled native select, which keeps phone keyboards and form posts simple. */
export function SelectField({
  label,
  children,
  className,
  ...props
}: ComponentProps<"select"> & { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className={cn(
          "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
          className
        )}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
