"use client";

import { routes } from "@/lib/routes";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import type { UserDto } from "@hookflow/shared";
import { ApiError, api, errorMessage } from "@/lib/api";
import { AuthSubmit } from "@/components/auth-submit";
import { ErrorMessage } from "@/components/common/states";
import { Field } from "@/components/common/form-field";
import { PasswordField } from "@/components/password-field";

const copy = {
  login: {
    title: "Welcome back",
    description: "Sign in to your HookFlow account.",
    submit: "Sign in",
    other: { text: "New to HookFlow?", href: routes.register, label: "Create an account" },
  },
  register: {
    title: "Create your account",
    description: "Set up HookFlow to start sending webhooks.",
    submit: "Create account",
    other: { text: "Already have an account?", href: routes.login, label: "Sign in" },
  },
} as const;

export function AuthForm({ mode }: { mode: keyof typeof copy }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | string>();
  const text = copy[mode];

  // Someone already signed in goes straight to the dashboard
  useEffect(() => {
    const controller = new AbortController();
    api<UserDto>("/auth/me", { signal: controller.signal })
      .then(() => window.location.replace(routes.dashboard))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await api<UserDto>(`/auth/${mode}`, {
        method: "POST",
        body: { email: form.get("email"), password: form.get("password") },
      });
      // A full load, so nothing from a previous account stays in memory
      window.location.assign(routes.dashboard);
    } catch (err) {
      setError(err instanceof ApiError ? err : errorMessage(err));
      setBusy(false);
    }
  }

  const apiError = error instanceof ApiError ? error : undefined;
  const emailError = apiError?.field("email");
  const passwordError = apiError?.field("password");
  const formError =
    emailError || passwordError ? undefined : typeof error === "string" ? error : error?.message;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{text.title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text.description}</p>
      <form method="post" onSubmit={submit} className="mt-7 space-y-5">
        {formError && <ErrorMessage>{formError}</ErrorMessage>}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete={mode === "login" ? "username" : "email"}
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          error={emailError}
          className="h-11"
          placeholder="Enter your email"
          inputPrefix={<Mail className="size-4" />}
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          minLength={mode === "register" ? 8 : undefined}
          maxLength={128}
          hint={mode === "register" ? "At least 8 characters." : undefined}
          error={passwordError}
          placeholder={mode === "login" ? "Enter your password" : "Choose a password"}
          inputPrefix={<LockKeyhole className="size-4" />}
          labelAction={mode === "login" && (
            <Link href={routes.forgotPassword} className="text-sm font-medium text-link hover:underline">
              Forgot password?
            </Link>
          )}
        />
        <AuthSubmit busy={busy}>{text.submit}<ArrowRight aria-hidden /></AuthSubmit>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {text.other.text}{" "}
        <Link href={text.other.href} className="font-medium text-link hover:underline">
          {text.other.label}
        </Link>
      </p>
    </>
  );
}
