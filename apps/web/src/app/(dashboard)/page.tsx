import type { Metadata } from "next";
import { Overview } from "@/features/overview";

export const metadata: Metadata = { title: "Overview · HookFlow" };

export default function Page() {
  return <Overview />;
}
