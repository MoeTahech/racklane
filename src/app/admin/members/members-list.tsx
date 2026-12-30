import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { MembershipEndCell } from "@/components/membership-end";
import { Pagination } from "@/components/pagination";
import { OpenRowLink, PersonCell } from "@/components/person-cell";
import { SearchForm } from "@/components/search-form";
import { MembershipStatusBadge } from "@/components/status-badge";
import { requirePageUser } from "@/lib/auth/session";
import { listHref, singleParams } from "@/lib/list-href";
import { membershipRowText } from "@/lib/memberships-ui/display";
import { MEMBER_FILTER_LABELS } from "@/lib/memberships-ui/labels";
import { listMembers, MEMBER_FILTERS, parseListPage } from "@/lib/services/memberships/queries";

type SearchParams = PageProps<"/admin/members">["searchParams"];

const PATH = "/admin/members";

/** The admin's member list: search, filters by base membership with their counts, and paging. */
export async function MembersList({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  await requirePageUser(listHref(PATH, singleParams(raw, ["q", "status"]), parseListPage(raw.page)), "ADMIN");
  const { members, counts, page, pageCount, query, filter, timeZone, now } = await listMembers(raw);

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
    <div className="flex flex-col gap-5">
      <SearchForm label="Search members" placeholder="Search by name or email" query={query} keep={{ status: filter ?? undefined }} />
      <FilterChips label="Filter by membership" chips={chips} />

      {members.length === 0 ? (
        <EmptyState
          title="No members found"
          description={query ? "Try a different name or email, or another filter." : filter ? "Nobody is in this list right now." : undefined}
        />
      ) : (
        <DataTable
          label="Members"
          look="rows"
          rows={members}
          rowKey={(member) => member.id}
          columns={[
            {
              id: "member",
              header: "Member",
              grow: true,
              cell: (member) => (
                <PersonCell
                  name={member.name}
                  href={`${PATH}/${member.id}`}
                  detail={member.email}
                  phoneDetail={member.base ? membershipRowText(member.base, timeZone, now) : "No membership"}
                />
              ),
            },
            {
              id: "plan",
              header: "Plan",
              stacked: "hidden",
              cell: ({ base }) =>
                base ? (
                  <>
                    <p>{base.planName}</p>
                    {base.seatRole === "PARTNER" ? <p className="text-sm text-muted-foreground">{base.ownerName}&apos;s partner</p> : null}
                  </>
                ) : (
                  <p className="text-muted-foreground">No membership</p>
                ),
            },
            {
              id: "status",
              header: "Status",
              stacked: "end",
              cell: ({ base }) => (base ? <MembershipStatusBadge status={base.status} /> : null),
            },
            {
              id: "ends",
              header: "Ends",
              stacked: "hidden",
              cell: ({ base }) => (base ? <MembershipEndCell membership={base} timeZone={timeZone} now={now} /> : null),
            },
            {
              id: "open",
              header: "Open",
              hideHeader: true,
              stacked: "hidden",
              align: "end",
              cell: (member) => <OpenRowLink href={`${PATH}/${member.id}`} />,
            },
          ]}
        />
      )}

      <Pagination page={page} pageCount={pageCount} hrefFor={(target) => listHref(PATH, { q: query, status: filter }, target)} />
    </div>
  );
}
