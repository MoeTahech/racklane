import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { UsersList } from "./users-list";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Main>
      <PageHeader title="Users" description="Who can sign in, and what they can do." />
      <Suspense fallback={<Skeleton className="h-128 rounded-2xl" />}>
        <UsersList searchParams={searchParams} />
      </Suspense>
    </Main>
  );
}
