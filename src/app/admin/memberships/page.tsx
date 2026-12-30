import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { MembershipsList } from "./memberships-list";
import { PendingFreezes } from "./pending-freezes";

export const metadata: Metadata = { title: "Memberships" };

export default function AdminMembershipsPage({ searchParams }: PageProps<"/admin/memberships">) {
  return (
    <Main className="flex flex-col gap-8">
      <PageHeader title="Memberships" description="Decide freeze requests and find any membership." />
      <section>
        <SectionHeader title="Pending freezes" description="Approve or reject each request before it starts." />
        <Suspense fallback={<Skeleton className="h-32 rounded-xl" />}>
          <PendingFreezes />
        </Suspense>
      </section>
      <section>
        <SectionHeader title="All memberships" description="Running ones come soonest to end first, ended ones latest first." />
        <Suspense fallback={<Skeleton className="h-128 rounded-2xl" />}>
          <MembershipsList searchParams={searchParams} />
        </Suspense>
      </section>
    </Main>
  );
}
