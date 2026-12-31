import Link from "next/link";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { SelectField } from "@/components/form-field";
import { HighlightedText } from "@/components/highlighted-text";
import { ListToolbar } from "@/components/list-toolbar";
import { MembershipEndCell } from "@/components/membership-end";
import { NoMatches } from "@/components/no-matches";
import { Pagination } from "@/components/pagination";
import { OpenRowLink, PersonCell } from "@/components/person-cell";
import { SearchForm } from "@/components/search-form";
import { MembershipStatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { requirePageUser } from "@/lib/auth/session";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { membershipRowText } from "@/lib/memberships-ui/display";
import { MEMBERSHIP_FILTER_LABELS, MEMBERSHIP_SOURCE_LABELS } from "@/lib/memberships-ui/labels";
import {
  listMemberships,
  MEMBERSHIP_FILTERS,
  MEMBERSHIP_SOURCES,
  parseListPage,
  type MembershipFilter,
  type MembershipListFilters,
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

/** Narrows the chosen list to a plan or a source: a GET form, so it needs its button without JavaScript. */
function ScopeForm({ filters, plans }: { filters: MembershipListFilters; plans: { id: string; name: string; active: boolean }[] }) {
  const { status } = filterParams(filters);
  return (
    <form role="search" aria-label="Filter memberships" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[13rem_11rem_auto] sm:justify-start">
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

/** The memberships by how they stand, with counts, narrowed by person, plan and source, with paging that keeps the filters. */
export async function MembershipsList({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  await requirePageUser(listHref(PATH, singleParams(raw, ["q", "status", "planId", "source"]), parseListPage(raw.page)), "ADMIN");
  const { memberships, counts, page, pageCount, filters, plans, timeZone, now } = await listMemberships(raw);
  const { query } = filters;
  const total = counts[filters.status];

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
    <div className="flex flex-col gap-5">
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
                    phoneDetail={membershipRowText({ ...m, planName: m.plan.name }, timeZone, now)}
                    highlight={query}
                  />
                  {/* The search finds partners too, so it says who they are. Level with the name, beside the initials. */}
                  {query && m.partnerNames.length > 0 ? (
                    <p className="ps-13 text-sm text-muted-foreground">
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
              cell: (m) => (
                <>
                  <p>{m.plan.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {MEMBERSHIP_SOURCE_LABELS[m.source]}
                    {/* Nobody holds a seat once it has ended. */}
                    {m.openSeats > 0 ? `, ${m.openSeats} ${m.openSeats === 1 ? "seat" : "seats"}` : null}
                  </p>
                </>
              ),
            },
            { id: "status", header: "Status", stacked: "end", cell: (m) => <MembershipStatusBadge status={m.status} /> },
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

      <Pagination page={page} pageCount={pageCount} hrefFor={(target) => listHref(PATH, listParams(filters), target)} />
    </div>
  );
}
