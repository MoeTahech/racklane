import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { ListToolbar } from "@/components/list-toolbar";
import { NoMatches } from "@/components/no-matches";
import { PageParts } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { SearchForm } from "@/components/search-form";
import { requirePageUser } from "@/lib/auth/session";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { MEMBER_FILTER_LABELS } from "@/lib/memberships-ui/labels";
import { listMembers, MEMBER_FILTERS, parseListPage } from "@/lib/services/memberships/queries";
import { MembersTable } from "./members-table";

type SearchParams = PageProps<"/admin/members">["searchParams"];

const PATH = "/admin/members";

/** The admin's member list: search, filters by base membership with their counts, and paging. */
export async function MembersList({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  await requirePageUser(listHref(PATH, singleParams(raw, ["q", "status"]), parseListPage(raw.page)), "ADMIN");
  const { members, counts, page, pageCount, query, filter, timeZone, now } = await listMembers(raw);
  const total = counts[filter ?? "all"];

  // Nobody is past due most of the time, so that filter shows only when it has someone or is the chosen one.
  const shown = (["all", ...MEMBER_FILTERS] as const).filter((name) => name !== "past_due" || counts.past_due > 0 || filter === "past_due");
  const chips = shown.map((name) => ({
    id: name,
    label: MEMBER_FILTER_LABELS[name],
    count: counts[name],
    href: listHref(PATH, { q: query, status: name === "all" ? null : name }),
    current: name === (filter ?? "all"),
  }));

  return (
    <PageParts>
      <ListToolbar
        search={
          <SearchForm label="Search members" path={PATH} query={query} keep={{ status: filter }} found={foundText(total, "person", "people")} />
        }
      >
        <FilterChips label="Filter by membership" chips={chips} />
      </ListToolbar>

      {members.length > 0 ? (
        <MembersTable label="Members" members={members} query={query} timeZone={timeZone} now={now} />
      ) : query && total === 0 ? (
        <NoMatches before="No members match" query={query} link={{ href: listHref(PATH, { status: filter }), label: "Show everyone" }} />
      ) : (
        <EmptyState title="No members found" description={filter ? "Nobody is in this list right now." : undefined} />
      )}

      <Pagination page={page} pageCount={pageCount} hrefFor={(target) => listHref(PATH, { q: query, status: filter }, target)} />
    </PageParts>
  );
}
