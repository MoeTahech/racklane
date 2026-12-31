import Link from "next/link";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { SelectField } from "@/components/form-field";
import { HighlightedText } from "@/components/highlighted-text";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { requirePageUser } from "@/lib/auth/session";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { MEMBERSHIP_FILTER_LABELS, MEMBERSHIP_SOURCE_LABELS } from "@/lib/memberships-ui/labels";
import {
  LIST_PAGE_SIZE,
  listMemberships,
  MEMBERSHIP_FILTERS,
  MEMBERSHIP_SOURCES,
  parseListPage,
  type MembershipFilter,
  type MembershipListFilters,
  type MembershipListItem,
} from "@/lib/services/memberships/queries";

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

/** Where it was sold and how many seats are taken; nobody holds a seat once it has ended. */
function soldAs({ source, openSeats }: Pick<MembershipListItem, "source" | "openSeats">): string {
  const seats = openSeats > 0 ? `, ${openSeats} ${openSeats === 1 ? "seat" : "seats"}` : "";
  return `${MEMBERSHIP_SOURCE_LABELS[source]}${seats}`;
}

type ScopeProps = { filters: MembershipListFilters; plans: { id: string; name: string; active: boolean }[] };

/** The chosen plan and source on paper, where the selects aren't printed. */
function PrintedScope({ filters, plans }: ScopeProps) {
  const plan = plans.find(({ id }) => id === filters.planId);
  const chosen = [plan && `Plan: ${plan.name}`, filters.source && `Source: ${MEMBERSHIP_SOURCE_LABELS[filters.source]}`].filter(Boolean);
  return chosen.length > 0 ? <PrintOnly>{chosen.join(", ")}</PrintOnly> : null;
}

/** Narrows the chosen list to a plan or a source: a GET form, so it needs its button without JavaScript. */
function ScopeForm({ filters, plans }: ScopeProps) {
  const { status } = filterParams(filters);
  return (
    <form role="search" aria-label="Filter memberships" className="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-[13rem_11rem_auto] sm:justify-start print:hidden">
      {filters.query ? <input type="hidden" name="q" value={filters.query} /> : null}
      {status ? <input type="hidden" name="status" value={status} /> : null}
      <SelectField id="filter-plan" name="planId" label="Plan" defaultValue={filters.planId ?? ""} className="w-full">
        <NativeSelectOption value="">All plans</NativeSelectOption>
        {plans.map((plan) => (
          <NativeSelectOption key={plan.id} value={plan.id}>
            {plan.active ? plan.name : `${plan.name} (no longer offered)`}
          </NativeSelectOption>
        ))}
      </SelectField>
      <SelectField id="filter-source" name="source" label="Source" defaultValue={filters.source ?? ""} className="w-full">
        <NativeSelectOption value="">Any source</NativeSelectOption>
        {MEMBERSHIP_SOURCES.map((source) => (
          <NativeSelectOption key={source} value={source}>
            {MEMBERSHIP_SOURCE_LABELS[source]}
          </NativeSelectOption>
        ))}
      </SelectField>
      <div className="col-span-full flex gap-2 sm:col-span-1">
        <Button type="submit" variant="outline">
          Apply
        </Button>
        {filters.planId || filters.source ? (
          <Link href={listHref(PATH, { q: filters.query, status })} className={buttonVariants({ variant: "ghost" })}>
            Clear
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** What the page shows, loaded once for `MembershipsList` and `MembershipsPages`, after the admin check. */
export async function loadMembershipsList(searchParams: SearchParams) {
  const raw = await searchParams;
  await requirePageUser(listHref(PATH, singleParams(raw, ["q", "status", "planId", "source"]), parseListPage(raw.page)), "ADMIN");
  const { counts, page, pageCount, filters, ...rest } = await listMemberships(raw);
  const hrefFor = (target: number) => listHref(PATH, listParams(filters), target);
  return { ...rest, counts, filters, pages: { page, pageCount, pageSize: LIST_PAGE_SIZE, total: counts[filters.status], hrefFor } };
}

type ListProps = { list: ReturnType<typeof loadMembershipsList> };

export async function MembershipsPages({ list }: ListProps) {
  return <ListPages {...(await list).pages} />;
}

/** The memberships by how they stand, with counts, narrowed by person, plan and source, with paging that keeps the filters. */
export async function MembershipsList({ list }: ListProps) {
  const { memberships, counts, pages, filters, plans, timeZone, now } = await list;
  const { query } = filters;
  const { total } = pages;

  const hrefOf = (status: MembershipFilter) => listHref(PATH, listParams({ ...filters, status }));
  // Nothing is past due most of the time, so that filter shows only when it has something or is the chosen one.
  const chips = MEMBERSHIP_FILTERS.filter((name) => name !== "past_due" || counts.past_due > 0 || filters.status === "past_due").map((name) => ({
    id: name,
    label: MEMBERSHIP_FILTER_LABELS[name],
    count: counts[name],
    href: hrefOf(name),
    current: name === filters.status,
  }));

  return (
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
        <FilterChips label="Filter by status" chips={chips} />
      </ListToolbar>
      <ScopeForm filters={filters} plans={plans} />
      <PrintedScope filters={filters} plans={plans} />

      {query && total === 0 ? (
        <NoMatches before="No memberships match" query={query} link={{ href: listHref(PATH, filterParams(filters)), label: "Show everyone" }} />
      ) : memberships.length === 0 ? (
        <EmptyState title="No memberships found" description={filters.planId || filters.source ? "Try another plan or source." : undefined} />
      ) : (
        <DataTable
          label="Memberships"
          look="rows"
          rows={memberships}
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
                    linkContext={`, ${m.plan.name}`}
                    detail={m.owner.email}
                    phoneDetail={<MembershipRowDetail membership={{ ...m, planName: m.plan.name }} timeZone={timeZone} now={now} />}
                    narrowDetail={`${m.plan.name}, ${soldAs(m)}`}
                    highlight={query}
                  />
                  {/* The search finds partners too, so it says who they are. Level with the name, beside the initials. */}
                  {query && m.partnerNames.length > 0 ? (
                    <p className="ps-11.5 text-sm text-muted-foreground">
                      With <HighlightedText text={m.partnerNames.join(", ")} query={query} />
                    </p>
                  ) : null}
                </div>
              ),
            },
            {
              id: "plan",
              header: "Plan",
              stacked: "hidden",
              wideOnly: true,
              cell: (m) => (
                <>
                  <p>{m.plan.name}</p>
                  <p className="text-sm text-muted-foreground">{soldAs(m)}</p>
                </>
              ),
            },
            { id: "status", header: "Status", stacked: "end", cell: (m) => <MembershipStatusBadge status={m.status} inRow /> },
            {
              id: "ends",
              header: "Ends",
              stacked: "hidden",
              cell: (m) => <MembershipEndCell membership={m} timeZone={timeZone} now={now} />,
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

      <Pagination {...pages} />
    </PageParts>
  );
}
