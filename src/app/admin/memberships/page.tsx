import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { FreezesWaiting } from "./freezes-waiting";
import { loadMembershipsList, MembershipsList, MembershipsPages } from "./memberships-list";

export const metadata: Metadata = { title: "Memberships" };

export default function AdminMembershipsPage({ searchParams }: PageProps<"/admin/memberships">) {
  // One load for the list and the title's page switch. Nothing waits for it outside their `<Suspense>`.
  const list = loadMembershipsList(searchParams);
  return (
    <Main>
      <PageHeader
        title="Memberships"
        pages={
          <Suspense fallback={null}>
            <MembershipsPages list={list} />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <FreezesWaiting />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-128 rounded-2xl" />}>
        <MembershipsList list={list} />
      </Suspense>
    </Main>
  );
}
