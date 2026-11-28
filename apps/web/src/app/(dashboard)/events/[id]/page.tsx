import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/ui";
import { EventDetail } from "@/features/event-detail";

export const metadata: Metadata = { title: "Event · HookFlow" };

export default function Page({ params }: PageProps<"/events/[id]">) {
  // The ID is only known at request time; the rest can be prerendered
  return (
    <Suspense fallback={<Loading />}>
      {params.then(({ id }) => (
        <EventDetail id={id} />
      ))}
    </Suspense>
  );
}
