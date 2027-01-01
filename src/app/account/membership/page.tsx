import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { MembershipView } from "./membership-view";

export const metadata: Metadata = { title: "Membership" };

/** The title, the card beside the side panel, and the payments, while the view loads. */
function MembershipSkeleton() {
  return (
    <div data-slot="membership-skeleton" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-2/3 md:w-72" />
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
        <Skeleton className="h-62.5 rounded-3xl md:h-65.5" />
        <Skeleton className="h-55 rounded-3xl md:h-65.5" />
      </div>
      <Skeleton className="h-34 rounded-2xl" />
    </div>
  );
}

export default function MembershipPage() {
  return (
    <PageContainer compact>
      <Suspense fallback={<MembershipSkeleton />}>
        <MembershipView />
      </Suspense>
    </PageContainer>
  );
}
