import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth-layout";
import { ForgotPasswordForm } from "@/components/password-recovery";

export const metadata: Metadata = { title: "Forgot password · HookFlow" };

export default function Page() {
  return <AuthLayout><ForgotPasswordForm /></AuthLayout>;
}
