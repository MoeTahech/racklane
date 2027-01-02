import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { loadMembersList, MembersList, MembersPages } from "./members-list";

export const metadata: Metadata = { title: "Members" };

export default function AdminMembersPage({ searchParams }: PageProps<"/admin/members">) {
  // One load for the list and the title's page switch. Nothing waits for it outside their `<Suspense>`.
  const list = loadMembersList(searchParams);
  return (
    <Main>
      <PageHeader
        title="Members"
        pages={
          <Suspense fallback={null}>
            <MembersPages list={list} />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-128 rounded-2xl" />}>
        <MembersList list={list} />
      </Suspense>
    </Main>
  );
}
