"use client";

import { routes } from "@/lib/routes";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type { UserDto } from "@hookflow/shared";
import { ApiError, api, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorMessage } from "@/components/common/states";
import { Field } from "@/components/common/form-field";

const copy = {
  login: {
    title: "Sign in to HookFlow",
    submit: "Sign in",
    other: { text: "New here?", href: "/register", label: "Create an account" },
  },
  register: {
    title: "Create your account",
    submit: "Create account",
    other: { text: "Already have an account?", href: "/login", label: "Sign in" },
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
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Link href={routes.home} aria-label="HookFlow home">
            <Logo />
          </Link>
        </div>
        <Card className="p-6">
          <h1 className="mb-5 text-lg font-semibold">{text.title}</h1>
          <form onSubmit={submit} className="space-y-4">
            {formError && <ErrorMessage>{formError}</ErrorMessage>}
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              error={emailError}
            />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "register" ? 8 : undefined}
              maxLength={128}
              hint={mode === "register" ? "At least 8 characters." : undefined}
              error={passwordError}
            />
            <Button type="submit" busy={busy} className="w-full">
              {text.submit}
            </Button>
          </form>
        </Card>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {text.other.text}{" "}
          <Link href={text.other.href} className="font-medium text-link hover:underline">
            {text.other.label}
          </Link>
        </p>
      </div>
    </main>
  );
}
