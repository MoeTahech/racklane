import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { SearchForm } from "@/components/search-form";
import { ENDING_TITLE, EndingSoon } from "./ending-soon";
import { FREEZES_TITLE, FreezeRequests } from "./freeze-requests";
import { NEW_MEMBERS_TITLE, NewMembers } from "./new-members";
import { TakenToday, TakenTodayFallback } from "./taken-today";
import { TodayDate } from "./today-date";
import { TodaySectionFallback } from "./today-section";

export const metadata: Metadata = { title: "Today" };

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
        <SearchForm action="/admin/members" label="Find a member by name or email" placeholder="Member's name or email" />
        <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
          <div className="flex min-w-0 flex-col gap-7">
            <Suspense fallback={<TodaySectionFallback title={FREEZES_TITLE} />}>
              <FreezeRequests searchParams={searchParams} />
            </Suspense>
            <Suspense fallback={<TodaySectionFallback title={ENDING_TITLE} />}>
              <EndingSoon />
            </Suspense>
            <Suspense fallback={<TodaySectionFallback title={NEW_MEMBERS_TITLE} />}>
              <NewMembers />
            </Suspense>
          </div>
          <Suspense fallback={<TakenTodayFallback />}>
            <TakenToday />
          </Suspense>
        </div>
      </div>
    </Main>
  );
}
