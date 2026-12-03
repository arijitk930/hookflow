import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/common/states";
import { EventDetail } from "@/features/event-detail";

export const metadata: Metadata = { title: "Event · HookFlow" };

export default function Page({ params }: PageProps<"/dashboard/events/[id]">) {
  // The ID is only known at request time; the rest can be prerendered
  return (
    <Suspense fallback={<Loading />}>
      {params.then(({ id }) => (
        <EventDetail id={id} />
      ))}
    </Suspense>
  );
}
