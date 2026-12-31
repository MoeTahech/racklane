import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ENDING_TITLE, EndingSoon } from "./ending-soon";
import { FindMember, isSearching } from "./find-member";
import { FREEZES_TITLE, FreezeRequests } from "./freeze-requests";
import { NEW_MEMBERS_TITLE, NewMembers } from "./new-members";
import { TakenToday, TakenTodayFallback } from "./taken-today";
import { TodayDate } from "./today-date";
import { TodaySectionFallback } from "./today-section";

export const metadata: Metadata = { title: "Today" };

type SearchParams = PageProps<"/admin/today">["searchParams"];

function TodayColumns({ lists, taken }: { lists: ReactNode; taken: ReactNode }) {
  return (
    <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
      <div className="flex min-w-0 flex-col gap-7">{lists}</div>
      {taken}
    </div>
  );
}

/** The lists of the day. A search shows what it finds in their place, and clearing it brings them back. */
async function TodayLists({ searchParams }: { searchParams: SearchParams }) {
  if (await isSearching(searchParams)) return null;
  return (
    <TodayColumns
      lists={
        <>
          <Suspense fallback={<TodaySectionFallback title={FREEZES_TITLE} />}>
            <FreezeRequests searchParams={searchParams} />
          </Suspense>
          <Suspense fallback={<TodaySectionFallback title={ENDING_TITLE} />}>
            <EndingSoon />
          </Suspense>
          <Suspense fallback={<TodaySectionFallback title={NEW_MEMBERS_TITLE} />}>
            <NewMembers />
          </Suspense>
        </>
      }
      taken={
        <Suspense fallback={<TakenTodayFallback />}>
          <TakenToday />
        </Suspense>
      }
    />
  );
}

/** What the front desk has to do today. Every part loads and fails on its own. */
export default function AdminTodayPage({ searchParams }: PageProps<"/admin/today">) {
  return (
    <Main>
      <PageHeader
        title="Today"
        description={
          // The space keeps the line's height until the day is known.
          <Suspense fallback={"\u00a0"}>
            <TodayDate />
          </Suspense>
        }
      />
      <div className="flex flex-col gap-7">
        {/* No field in the fallback: what is typed into it would be lost when the real one takes its place. */}
        <Suspense fallback={<Skeleton className="h-13.5 rounded-2xl" />}>
          <FindMember searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <TodayLists searchParams={searchParams} />
        </Suspense>
      </div>
    </Main>
  );
}
