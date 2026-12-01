"use client";

import { useEffect, useId, useRef, useState } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { errorMessage } from "@/lib/api";

const buttonStyles = {
  primary: "bg-violet-500 text-white hover:bg-violet-400",
  secondary: "border border-white/12 text-slate-200 hover:bg-white/5",
  danger: "bg-rose-600 text-white hover:bg-rose-500",
  ghost: "text-slate-400 hover:bg-white/5 hover:text-slate-100",
} as const;

export function Button({
  variant = "primary",
  busy = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonStyles;
  busy?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${buttonStyles[variant]} ${className}`}
      {...props}
    >
      {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-300">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        className="w-full rounded-lg border border-white/12 bg-[#0b1020] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 aria-invalid:border-rose-400/70"
        {...props}
      />
      {note && (
        <p id={noteId} className={`mt-1.5 text-xs ${error ? "text-rose-300" : "text-slate-500"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-300">
        {label}
      </label>
      <select
        id={id}
        className="w-full rounded-lg border border-white/12 bg-[#0b1020] px-3 py-2 text-sm text-slate-100"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export function LoadMore({
  show,
  busy,
  error,
  onClick,
}: {
  show: boolean;
  busy: boolean;
  error?: string;
  onClick: () => void;
}) {
  return (
    <>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {show && (
        <div className="text-center">
          <Button variant="secondary" onClick={onClick} busy={busy}>
            Load more
          </Button>
        </div>
      )}
    </>
  );
}

export function ErrorMessage({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-400/25 bg-rose-400/8 p-3 text-sm text-rose-200"
    >
      <CircleAlert size={17} className="shrink-0" aria-hidden />
      <span className="flex-1">{children}</span>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
      <LoaderCircle size={18} className="animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-white/8 bg-[#101729] ${className}`}>{children}</div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="px-6 py-14 text-center">
      <h2 className="font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </Card>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-slate-400">{description}</p>
      </div>
      {action}
    </div>
  );
}

const badgeStyles = {
  success: "bg-emerald-400/10 text-emerald-300",
  muted: "bg-white/6 text-slate-400",
  danger: "bg-rose-400/10 text-rose-300",
  warning: "bg-amber-400/10 text-amber-300",
  info: "bg-sky-400/10 text-sky-300",
} as const;

export type Tone = keyof typeof badgeStyles;

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${badgeStyles[tone]}`}>
      {children}
    </span>
  );
}

/** A native modal dialog, which provides focus trapping and an inert background. */
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  /** Omit for dialogs that must be closed with one of their own buttons. */
  onClose?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClose={() => {
        // Browsers can force a dialog shut on a repeated Escape
        const dialog = ref.current;
        if (!dialog || dialog.open) return;
        if (onClose) onClose();
        else dialog.showModal();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl backdrop:bg-black/70"
    >
      <h2 id={titleId} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

/** Confirmation for actions that can't be undone. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setBusy(true);
    setError(undefined);
    try {
      await onConfirm();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={busy ? undefined : onClose}>
      <div className="text-sm leading-6 text-slate-300">{children}</div>
      {error && (
        <div className="mt-4">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" onClick={confirm} busy={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
