import type { Metadata } from "next";
import { Endpoints } from "@/features/endpoints";

export const metadata: Metadata = { title: "Endpoints · HookFlow" };

export default function Page() {
  return <Endpoints />;
}
