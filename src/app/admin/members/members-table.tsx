import { DataTable } from "@/components/data-table";
import { MembershipEndCell, MembershipRowDetail } from "@/components/membership-end";
import { OpenRowLink, PersonCell } from "@/components/person-cell";
import { MembershipStatusBadge } from "@/components/status-badge";
import type { MemberListItem } from "@/lib/services/memberships/queries";

type MembersTableProps = {
  label: string;
  members: readonly MemberListItem[];
  /** What was searched for, marked in the names and emails. */
  query: string;
  timeZone: string;
  now: Date;
};

const memberHref = (id: string) => `/admin/members/${id}`;

/** Whose partner this is; null for an owner. */
const partnerOf = ({ seatRole, ownerName }: NonNullable<MemberListItem["base"]>) =>
  seatRole === "PARTNER" ? `${ownerName}'s partner` : null;

/** People with their base membership, on the members list and as Today's search results. */
export function MembersTable({ label, members, query, timeZone, now }: MembersTableProps) {
  return (
    <DataTable
      label={label}
      look="rows"
      rowLinks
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
              href={memberHref(member.id)}
              detail={member.email}
              phoneDetail={
                member.base ? <MembershipRowDetail membership={member.base} timeZone={timeZone} now={now} /> : "No membership"
              }
              narrowDetail={member.base ? [member.base.planName, partnerOf(member.base)].filter(Boolean).join(", ") : "No membership"}
              highlight={query}
            />
          ),
        },
        {
          id: "plan",
          header: "Plan",
          stacked: "hidden",
          wideOnly: true,
          cell: ({ base }) =>
            base ? (
              <>
                <p>{base.planName}</p>
                {base.seatRole === "PARTNER" ? <p className="text-sm text-muted-foreground">{partnerOf(base)}</p> : null}
              </>
            ) : (
              <p className="text-muted-foreground">No membership</p>
            ),
        },
        {
          id: "status",
          header: "Status",
          stacked: "end",
          cell: ({ base }) => (base ? <MembershipStatusBadge status={base.status} inRow /> : null),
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
          cell: (member) => <OpenRowLink href={memberHref(member.id)} />,
        },
      ]}
    />
  );
}
