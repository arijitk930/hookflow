"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Field } from "@/components/common/form-field";
import { ErrorMessage } from "@/components/common/states";
import { PasswordField } from "@/components/password-field";
import { AuthSubmit } from "@/components/auth-submit";
import { api, ApiError, errorMessage } from "@/lib/api";
import { routes } from "@/lib/routes";

const heading = "text-3xl font-semibold tracking-tight text-balance sm:text-4xl";
const description = "mt-2 text-sm leading-relaxed text-muted-foreground";

function BackToLogin() {
  return (
    <Link href={routes.login} className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-link hover:underline">
      <ArrowLeft aria-hidden className="size-4" /> Back to sign in
    </Link>
  );
}

const requestAnother = (
  <Link href={routes.forgotPassword} className="font-medium text-link hover:underline">
    Request a new link
  </Link>
);

export function ForgotPasswordForm() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    setError(undefined);
    setBusy(true);
    try {
      await api<null>("/auth/forgot-password", { method: "POST", body: { email } });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const emailError = error instanceof ApiError ? error.field("email") : undefined;

  return (
    <>
      <h1 className={heading}>{sent ? "Check your inbox" : "Forgot your password?"}</h1>
      {sent ? (
        <p role="status" className={description}>
          If the email is linked to a HookFlow account, we’ll send a password reset link. It expires after 30 minutes.
        </p>
      ) : (
        <>
          <p className={description}>Enter the email you use for HookFlow to request a reset link.</p>
          <form method="post" onSubmit={submit} className="mt-8 space-y-5">
            {Boolean(error) && !emailError && <ErrorMessage>{errorMessage(error)}</ErrorMessage>}
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              required
              maxLength={254}
              error={emailError}
              className="h-11"
            />
            <AuthSubmit busy={busy}>Send reset link</AuthSubmit>
          </form>
        </>
      )}
      <BackToLogin />
    </>
  );
}

function readResetToken() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function ResetPasswordForm() {
  const token = useSyncExternalStore<string | null | undefined>(subscribeToHash, readResetToken, () => undefined);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>();
  const [confirmError, setConfirmError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const form = new FormData(event.currentTarget);
    const password = form.get("password");
    setError(undefined);
    setConfirmError(undefined);
    if (password !== form.get("passwordConfirmation")) {
      setConfirmError("The passwords don’t match.");
      return;
    }
    setBusy(true);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, password } });
      setSaved(true);
      window.history.replaceState(window.history.state, "", routes.resetPassword);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const passwordError = error instanceof ApiError ? error.field("password") : undefined;
  const invalid = error instanceof ApiError && error.code === "INVALID_RESET_LINK";

  return (
    <>
      <h1 className={heading}>{saved ? "Password updated" : "Set a new password"}</h1>
      {saved ? (
        <p role="status" className={description}>You can sign in with your new password. Previous sessions have been signed out.</p>
      ) : invalid || token === null ? (
        <p role="status" className={description}>This reset link is invalid or expired. {requestAnother}.</p>
      ) : token ? (
        <form method="post" onSubmit={submit} className="mt-8 space-y-5">
          {Boolean(error) && !passwordError && <ErrorMessage>{errorMessage(error)}</ErrorMessage>}
          <PasswordField
            label="New password" name="password" autoComplete="new-password"
            required minLength={8} maxLength={128} hint="At least 8 characters." error={passwordError}
          />
          <PasswordField
            label="Confirm password" name="passwordConfirmation" autoComplete="new-password"
            required minLength={8} maxLength={128} error={confirmError}
          />
          <AuthSubmit busy={busy}>Update password</AuthSubmit>
        </form>
      ) : (
        <p role="status" className={description}>Checking the reset link…</p>
      )}
      <BackToLogin />
    </>
  );
}
