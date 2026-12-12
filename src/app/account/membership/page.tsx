import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { MembershipView } from "./membership-view";

export const metadata: Metadata = { title: "Membership" };

/** The header, period card, two stat tiles and the Manage card, while the view loads. */
function MembershipSkeleton() {
  return (
    <div data-slot="membership-skeleton" className="flex flex-col gap-4">
      <div className="mb-2 flex flex-col gap-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-10 w-2/3 sm:h-12" />
      </div>
      <Skeleton className="h-52 rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-44 rounded-xl" />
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
