import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { FreezesWaiting } from "./freezes-waiting";
import { MembershipsList } from "./memberships-list";

export const metadata: Metadata = { title: "Memberships" };

export default function AdminMembershipsPage({ searchParams }: PageProps<"/admin/memberships">) {
  return (
    <Main>
      <PageHeader title="Memberships" />
      <Suspense fallback={null}>
        <FreezesWaiting />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-128 rounded-2xl" />}>
        <MembershipsList searchParams={searchParams} />
      </Suspense>
    </Main>
  );
}
