import type { Metadata } from "next";
import { Deliveries } from "@/features/deliveries";

export const metadata: Metadata = { title: "Deliveries · HookFlow" };

export default function Page() {
  return <Deliveries />;
}
