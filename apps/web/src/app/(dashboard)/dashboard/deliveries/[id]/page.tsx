import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/common/states";
import { DeliveryDetail } from "@/features/delivery-detail";

export const metadata: Metadata = { title: "Delivery · HookFlow" };

export default function Page({ params }: PageProps<"/dashboard/deliveries/[id]">) {
  // The ID is only known at request time; the rest can be prerendered
  return (
    <Suspense fallback={<Loading />}>
      {params.then(({ id }) => (
        <DeliveryDetail id={id} />
      ))}
    </Suspense>
  );
}
