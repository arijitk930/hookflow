import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth-layout";
import { ResetPasswordForm } from "@/components/password-recovery";

export const metadata: Metadata = { title: "Reset password · HookFlow", referrer: "no-referrer" };

export default function Page() {
  return <AuthLayout><ResetPasswordForm /></AuthLayout>;
}
