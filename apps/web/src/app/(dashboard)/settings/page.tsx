import type { Metadata } from "next";
import { ApiKeys } from "@/features/api-keys";

export const metadata: Metadata = { title: "Settings · HookFlow" };

export default function Page() {
  return <ApiKeys />;
}
