import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { loadUsersList, UsersList, UsersPages } from "./users-list";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  // One load for the list and the title's page switch. Nothing waits for it outside their `<Suspense>`.
  const list = loadUsersList(searchParams);
  return (
    <Main>
      <PageHeader
        title="Users"
        pages={
          <Suspense fallback={null}>
            <UsersPages list={list} />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-128 rounded-2xl" />}>
        <UsersList list={list} />
      </Suspense>
    </Main>
  );
}
