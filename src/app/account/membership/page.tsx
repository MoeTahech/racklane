import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { MembershipView } from "./membership-view";

export const metadata: Metadata = { title: "Membership" };

/** The header, the period card with its two stat tiles, and the freeze card, while the view loads. */
function MembershipSkeleton() {
  return (
    <div data-slot="membership-skeleton" className="flex flex-col gap-4 lg:gap-6">
      <div className="mb-2 flex flex-col gap-3 lg:mb-0">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-11 w-2/3 lg:h-18 lg:w-1/2" />
      </div>
      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:gap-5">
        <Skeleton className="h-87 rounded-3xl lg:h-100" />
        <div className="grid gap-3.5 min-[22rem]:max-lg:grid-cols-2 lg:gap-5">
          <Skeleton className="h-33 rounded-2xl lg:h-auto" />
          <Skeleton className="h-33 rounded-2xl lg:h-auto" />
        </div>
      </div>
      <Skeleton className="h-34 rounded-2xl" />
    </div>
  );
}

export default function MembershipPage() {
  return (
    <PageContainer>
      <Suspense fallback={<MembershipSkeleton />}>
        <MembershipView />
      </Suspense>
    </PageContainer>
  );
}
