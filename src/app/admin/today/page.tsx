import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { PageColumns, PageSections, StreamedSection } from "@/components/page-parts";
import { Skeleton } from "@/components/ui/skeleton";
import { ENDING_TITLE, EndingSoon } from "./ending-soon";
import { FindMember, isSearching } from "./find-member";
import { FREEZES_TITLE, FreezeRequests } from "./freeze-requests";
import { NEW_MEMBERS_TITLE, NewMembers } from "./new-members";
import { TAKEN_TITLE, TakenToday } from "./taken-today";
import { TodayDate } from "./today-date";
import { TodaySectionFallback } from "./today-section";

export const metadata: Metadata = { title: "Today" };

type SearchParams = PageProps<"/admin/today">["searchParams"];

/** The lists of the day. A search shows what it finds in their place, and clearing it brings them back. */
async function TodayLists({ searchParams }: { searchParams: SearchParams }) {
  if (await isSearching(searchParams)) return null;
  return (
    <PageColumns
      wideAside
      aside={
        <>
          <StreamedSection fallback={<TodaySectionFallback title={TAKEN_TITLE} />}>
            <TakenToday />
          </StreamedSection>
          <StreamedSection fallback={<TodaySectionFallback title={NEW_MEMBERS_TITLE} />}>
            <NewMembers />
          </StreamedSection>
        </>
      }
    >
      <StreamedSection fallback={<TodaySectionFallback title={FREEZES_TITLE} />}>
        <FreezeRequests searchParams={searchParams} />
      </StreamedSection>
      <StreamedSection fallback={<TodaySectionFallback title={ENDING_TITLE} />}>
        <EndingSoon />
      </StreamedSection>
    </PageColumns>
  );
}

/** What the front desk has to do today. Every part loads and fails on its own. */
export default function AdminTodayPage({ searchParams }: PageProps<"/admin/today">) {
  return (
    <Main>
      <PageHeader
        title="Today"
        note={
          // The space keeps the line's height until the day is known.
          <Suspense fallback={"\u00a0"}>
            <TodayDate />
          </Suspense>
        }
      />
      <PageSections>
        {/* No field in the fallback: what is typed into it would be lost when the real one takes its place. */}
        <Suspense fallback={<Skeleton className="h-11 rounded-xl" />}>
          <FindMember searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <TodayLists searchParams={searchParams} />
        </Suspense>
      </PageSections>
    </Main>
  );
}
