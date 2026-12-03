import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { AuthLayout } from "@/components/auth-layout";

export const metadata: Metadata = { title: "Create account · HookFlow" };

export default function Page() {
  return <AuthLayout><AuthForm mode="register" /></AuthLayout>;
}
