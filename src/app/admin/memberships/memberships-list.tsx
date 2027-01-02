import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { DataTable, type DataTableGroup } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { FilterSelect } from "@/components/filter-select";
import { HighlightedText, matchesQuery } from "@/components/highlighted-text";
import { ListPages } from "@/components/list-pages";
import { ListToolbar } from "@/components/list-toolbar";
import { MembershipEndCell, MembershipRowDetail } from "@/components/membership-end";
import { NoMatches } from "@/components/no-matches";
import { PageParts } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { OpenRowLink, PersonCell } from "@/components/person-cell";
import { PrintOnly } from "@/components/print-only";
import { SearchForm } from "@/components/search-form";
import { MembershipStatusBadge } from "@/components/status-badge";
import { requirePageUser } from "@/lib/auth/session";
import { countText, foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { MEMBERSHIP_FILTER_LABELS, MEMBERSHIP_GROUP_TITLES, MEMBERSHIP_SOURCE_LABELS } from "@/lib/memberships-ui/labels";
import {
  LIST_PAGE_SIZE,
  listMemberships,
  MEMBERSHIP_FILTERS,
  MEMBERSHIP_SOURCES,
  parseListPage,
  type MembershipGroup,
  type MembershipListFilters,
  type MembershipListItem,
} from "@/lib/services/memberships/queries";
import { ExtendButton } from "./extend-panel";

type SearchParams = PageProps<"/admin/memberships">["searchParams"];

const PATH = "/admin/memberships";

/** The filters as search params; the default `running` is left out. */
function filterParams({ status, planId, source }: Omit<MembershipListFilters, "query">) {
  return { status: status === "running" ? null : status, planId, source };
}

/** The search and the filters as search params. */
function listParams(filters: MembershipListFilters) {
  return { q: filters.query, ...filterParams(filters) };
}

/** The list with some of its filters changed, from its first page. */
function hrefWith(filters: MembershipListFilters, changed: Partial<MembershipListFilters>): string {
  return listHref(PATH, listParams({ ...filters, ...changed }));
}

type ScopeProps = { filters: MembershipListFilters; plans: { id: string; name: string; active: boolean }[] };

/** The chosen plan and source on paper, where the selects aren't printed. */
function PrintedScope({ filters, plans }: ScopeProps) {
  const plan = plans.find(({ id }) => id === filters.planId);
  const chosen = [plan && `Plan: ${plan.name}`, filters.source && `Source: ${MEMBERSHIP_SOURCE_LABELS[filters.source]}`].filter(Boolean);
  return chosen.length > 0 ? <PrintOnly>{chosen.join(", ")}</PrintOnly> : null;
}

/** How they stand, the plan and the source, in one row beside the search. */
function Filters({ filters, plans, counts }: ScopeProps & { counts: Awaited<ReturnType<typeof listMemberships>>["counts"] }) {
  // Nothing is past due most of the time, so that filter shows only when it has something or is the chosen one.
  const chips = MEMBERSHIP_FILTERS.filter((name) => name !== "past_due" || counts.past_due > 0 || filters.status === "past_due").map((status) => ({
    id: status,
    label: MEMBERSHIP_FILTER_LABELS[status],
    count: counts[status],
    href: hrefWith(filters, { status }),
    current: status === filters.status,
  }));
  const planOptions = [
    { id: "", label: "All plans", href: hrefWith(filters, { planId: null }) },
    ...plans.map(({ id, name, active }) => ({ id, label: active ? name : `${name} (no longer offered)`, href: hrefWith(filters, { planId: id }) })),
  ];
  const sourceOptions = [
    { id: "", label: "All sources", href: hrefWith(filters, { source: null }) },
    ...MEMBERSHIP_SOURCES.map((source) => ({ id: source, label: MEMBERSHIP_SOURCE_LABELS[source], href: hrefWith(filters, { source }) })),
  ];
  return (
    <FilterChips
      label="Filter by status"
      chips={chips}
      after={
        <>
          <FilterSelect short label="Plan" value={filters.planId ?? ""} options={planOptions} />
          <FilterSelect short label="Source" value={filters.source ?? ""} options={sourceOptions} />
        </>
      }
    />
  );
}

/** What the page shows, loaded once for `MembershipsList` and `MembershipsPages`, after the admin check. */
export async function loadMembershipsList(searchParams: SearchParams) {
  const raw = await searchParams;
  const address = listHref(PATH, singleParams(raw, ["q", "status", "planId", "source"]), parseListPage(raw.page));
  await requirePageUser(address, "ADMIN");
  const { counts, page, pageCount, filters, ...rest } = await listMemberships(raw);
  const hrefFor = (target: number) => listHref(PATH, listParams(filters), target);
  return { ...rest, address, counts, filters, pages: { page, pageCount, pageSize: LIST_PAGE_SIZE, total: counts[filters.status], hrefFor } };
}

type ListProps = { list: ReturnType<typeof loadMembershipsList> };

export async function MembershipsPages({ list }: ListProps) {
  return <ListPages {...(await list).pages} />;
}

type Row = MembershipListItem & { groupId: MembershipGroup["id"] };

/**
 * Somebody has at most one gym membership at a time, so those are counted as people. The others are counted as memberships: one
 * person can have several packs, and several memberships that have ended.
 */
function groupCount({ id, total }: MembershipGroup): string {
  return id === "passes" || id === "ended" ? countText(total, "membership", "memberships") : countText(total, "person", "people");
}

function tableGroup(group: MembershipGroup): DataTableGroup<Row> {
  return {
    id: group.id,
    title: MEMBERSHIP_GROUP_TITLES[group.id],
    count: groupCount(group),
    rows: group.memberships.map((membership) => ({ ...membership, groupId: group.id })),
  };
}

/** What a search found a row by, when that isn't the name on it: the email, or a partner. Level with the name, beside the initials. */
function FoundBy({ row, query }: { row: Row; query: string }) {
  if (!query) return null;
  const { owner, partnerNames } = row;
  const byEmail = matchesQuery(owner.email, query) && !matchesQuery(owner.name, query);
  return (
    <>
      {byEmail ? (
        <p className="ps-11.5 text-sm wrap-anywhere text-muted-foreground max-[360px]:ps-0">
          <HighlightedText text={owner.email} query={query} />
        </p>
      ) : null}
      {partnerNames.length > 0 ? (
        <p className="ps-11.5 text-sm text-muted-foreground max-[360px]:ps-0">
          With <HighlightedText text={partnerNames.join(", ")} query={query} />
        </p>
      ) : null}
    </>
  );
}

/** The memberships by how they stand, the running ones in groups by when they end, with paging that keeps the filters. */
export async function MembershipsList({ list }: ListProps) {
  const { address, groups, counts, pages, filters, plans, timeZone, now } = await list;
  const { query } = filters;
  const { total } = pages;

  return (
    <ActionResultsProvider address={address}>
      <PageParts>
        <ListToolbar
          search={
            <SearchForm
              label="Search memberships"
              path={PATH}
              query={query}
              keep={filterParams(filters)}
              found={foundText(total, "membership", "memberships")}
            />
          }
        >
          <Filters filters={filters} plans={plans} counts={counts} />
        </ListToolbar>
        <PrintedScope filters={filters} plans={plans} />

        <div>
          <ActionResults />
          {query && total === 0 ? (
            <NoMatches before="No memberships match" query={query} link={{ href: listHref(PATH, filterParams(filters)), label: "Show everyone" }} />
          ) : groups.length === 0 ? (
            <EmptyState title="No memberships found" description={filters.planId || filters.source ? "Try another plan or source." : undefined} />
          ) : (
            <DataTable
              label="Memberships"
              look="rows"
              headless
              rowLinks
              groups={groups.map(tableGroup)}
              rowKey={(m) => m.id}
              columns={[
                {
                  id: "owner",
                  header: "Member",
                  grow: true,
                  cell: (m) => (
                    <div>
                      <PersonCell
                        name={m.owner.name}
                        href={`${PATH}/${m.id}`}
                        linkContext={`, ${m.planName}`}
                        // Not as text, which would mark the letters of the search in it: no search looks at the plan.
                        detail={<>{m.planName}</>}
                        phoneDetail={<MembershipRowDetail membership={m} timeZone={timeZone} now={now} />}
                        highlight={query}
                      />
                      <FoundBy row={m} query={query} />
                    </div>
                  ),
                },
                {
                  id: "status",
                  header: "Status",
                  // Beside a button there is no room for the sign that all is well.
                  stacked: (m) => (m.extension && m.status === "ACTIVE" ? "hidden" : "end"),
                  cell: (m) => <MembershipStatusBadge status={m.usedUp ? "USED_UP" : m.status} inRow />,
                },
                {
                  id: "ends",
                  header: "Ends",
                  stacked: "hidden",
                  cell: (m) => <MembershipEndCell membership={m} timeZone={timeZone} now={now} weekday={m.groupId === "soon"} />,
                },
                {
                  id: "extend",
                  header: "Extend",
                  hideHeader: true,
                  align: "end",
                  stacked: "end",
                  cell: (m) =>
                    m.extension ? (
                      // Above the name's link, which covers the whole row on phones.
                      <div className="relative">
                        <ExtendButton
                          membershipId={m.id}
                          planName={m.planName}
                          payer={m.owner}
                          extension={m.extension}
                          timeZone={timeZone}
                          variant="secondary"
                          size="default"
                          context={`, ${m.owner.name}, ${m.planName}`}
                        />
                      </div>
                    ) : null,
                },
                {
                  id: "open",
                  header: "Open",
                  hideHeader: true,
                  stacked: "hidden",
                  align: "end",
                  cell: (m) => <OpenRowLink href={`${PATH}/${m.id}`} />,
                },
              ]}
            />
          )}
        </div>

        <Pagination {...pages} />
      </PageParts>
    </ActionResultsProvider>
  );
}
