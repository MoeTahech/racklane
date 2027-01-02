import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { ListPages } from "@/components/list-pages";
import { ListToolbar } from "@/components/list-toolbar";
import { NoMatches } from "@/components/no-matches";
import { PageParts } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { SearchForm } from "@/components/search-form";
import { requirePageUser } from "@/lib/auth/session";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { MEMBER_FILTER_LABELS } from "@/lib/memberships-ui/labels";
import { LIST_PAGE_SIZE, listMembers, MEMBER_FILTERS, parseListPage } from "@/lib/services/memberships/queries";
import { MembersTable } from "./members-table";

type SearchParams = PageProps<"/admin/members">["searchParams"];

const PATH = "/admin/members";

/** What the page shows, loaded once for `MembersList` and `MembersPages`, after the admin check. */
export async function loadMembersList(searchParams: SearchParams) {
  const raw = await searchParams;
  await requirePageUser(listHref(PATH, singleParams(raw, ["q", "status"]), parseListPage(raw.page)), "ADMIN");
  const { counts, page, pageCount, query, filter, ...rest } = await listMembers(raw);
  const hrefFor = (target: number) => listHref(PATH, { q: query, status: filter }, target);
  return { ...rest, counts, query, filter, pages: { page, pageCount, pageSize: LIST_PAGE_SIZE, total: counts[filter ?? "all"], hrefFor } };
}

type ListProps = { list: ReturnType<typeof loadMembersList> };

export async function MembersPages({ list }: ListProps) {
  return <ListPages {...(await list).pages} />;
}

/** The admin's member list: search, filters by base membership with their counts, and paging. */
export async function MembersList({ list }: ListProps) {
  const { members, counts, pages, query, filter, timeZone, now } = await list;
  const { total } = pages;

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

      <Pagination {...pages} />
    </PageParts>
  );
}
