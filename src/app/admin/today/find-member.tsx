import { ADMIN_HOME } from "@/components/layout/nav";
import { NoMatches } from "@/components/no-matches";
import { PageSections } from "@/components/page-parts";
import { SearchForm } from "@/components/search-form";
import { requirePageUser } from "@/lib/auth/session";
import { countText, foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { loadOrNull } from "@/lib/load-or-null";
import { searchMembers } from "@/lib/services/memberships/queries";
import { parseListSearch } from "@/lib/services/users";
import { MembersTable } from "../members/members-table";
import { PartUnavailable, TodaySection } from "./today-section";

type SearchParams = PageProps<"/admin/today">["searchParams"];

/** Whether Today shows the people a search finds in place of its lists. */
export async function isSearching(searchParams: SearchParams): Promise<boolean> {
  return parseListSearch((await searchParams).q) !== "";
}

/** The search over all members and, while there is one, the first people it finds. */
export async function FindMember({ searchParams }: { searchParams: SearchParams }) {
  const { q, freezes } = singleParams(await searchParams, ["q", "freezes"]);
  const keep = { freezes: freezes === "all" ? freezes : null };
  await requirePageUser(listHref(ADMIN_HOME, { q, ...keep }), "ADMIN");
  const query = parseListSearch(q);
  const result = query ? await loadOrNull("[today] member search unavailable", () => searchMembers({ q: query })) : null;

  return (
    <PageSections>
      <SearchForm
        label="Find a member by name or email"
        path={ADMIN_HOME}
        query={query}
        keep={keep}
        found={result ? foundText(result.total, "person", "people") : undefined}
      />
      {query ? (
        <TodaySection
          title="Search results"
          count={result?.total ? countText(result.total, "person", "people") : undefined}
          more={
            result && result.total > result.members.length
              ? { href: listHref("/admin/members", { q: query }), label: `See all ${result.total}` }
              : null
          }
        >
          {!result ? (
            <PartUnavailable />
          ) : result.total === 0 ? (
            <NoMatches before="No members match" query={query} link={{ href: listHref(ADMIN_HOME, keep), label: "Back to today" }} />
          ) : (
            <MembersTable label="Search results" members={result.members} query={query} timeZone={result.timeZone} now={result.now} />
          )}
        </TodaySection>
      ) : null}
    </PageSections>
  );
}
