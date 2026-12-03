import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { AuthLayout } from "@/components/auth-layout";

export const metadata: Metadata = { title: "Sign in · HookFlow" };

export default function Page() {
  return <AuthLayout><AuthForm mode="login" /></AuthLayout>;
}
