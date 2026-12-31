import { notFound } from "next/navigation";
import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { DataTable } from "@/components/data-table";
import { DetailList, type DetailItem } from "@/components/detail-list";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { PersonCell } from "@/components/person-cell";
import { FreezeStatusBadge, InviteStatusBadge, MembershipStatusBadge, membershipStatusLabel } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser } from "@/lib/auth/session";
import {
  canCancelFreeze,
  formatDay,
  freezeDayCount,
  freezeDaysText,
  membershipEndText,
  periodText,
  pluralDays,
} from "@/lib/memberships-ui/display";
import { CREDIT_REASON_LABELS, FREEZE_CATEGORY_LABELS, MEMBER_ROLE_LABELS, MEMBERSHIP_SOURCE_LABELS } from "@/lib/memberships-ui/labels";
import {
  getMembershipDetail,
  parseListPage,
  type MembershipDetail,
  type MembershipDetailInvite,
  type MembershipDetailSeat,
} from "@/lib/services/memberships/queries";
import { formatLocal } from "@/lib/time";
import { ExtendButton } from "../extend-panel";
import { ApproveFreezeButton, CancelFreezeButton, RejectFreezeButton, RemovePartnerButton, RevokeInviteButton } from "../row-actions";
import { HistorySection } from "./history-section";
import { PaymentsSection } from "./payments-section";

type Membership = MembershipDetail["membership"];

/** This page's URL, on the given page of the audit trail. */
function membershipHref(membershipId: string, auditPage: number): string {
  const path = `/admin/memberships/${encodeURIComponent(membershipId)}`;
  return auditPage > 1 ? `${path}?auditPage=${auditPage}` : path;
}

function isRunning(m: Membership): boolean {
  return m.endedAt === null;
}

/** The status, the period, and what its end means today. A pass's period says that itself while it runs. */
function Standing({ detail, now }: { detail: MembershipDetail; now: Date }) {
  const { membership: m, timeZone } = detail;
  const saysItself = m.endsAtClosing && isRunning(m);
  const end = saysItself ? null : membershipEndText(m, timeZone, now).detail;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-base">
      <MembershipStatusBadge status={m.status} />
      <span>{periodText(m, timeZone, now)}</span>
      {end ? <strong className="font-semibold text-foreground">{end}</strong> : null}
    </span>
  );
}

function seatText(seat: MembershipDetailSeat, timeZone: string): string {
  const role = MEMBER_ROLE_LABELS[seat.role];
  const joined = formatDay(seat.joinedAt, timeZone);
  return seat.endedAt ? `${role}, ${joined} until ${formatDay(seat.endedAt, timeZone)}` : `${role}, since ${joined}`;
}

function Seats({ detail }: { detail: MembershipDetail }) {
  const { seats, membership, timeZone } = detail;
  return (
    <section>
      <SectionHeader title="Seats" />
      <DataTable
        label="Seats"
        look="rows"
        rows={seats}
        rowKey={(seat) => seat.id}
        columns={[
          {
            id: "person",
            header: "Person",
            grow: true,
            cell: (seat) => (
              <PersonCell
                name={seat.user.name}
                href={`/admin/members/${seat.user.id}`}
                linkContext={`, ${seatText(seat, timeZone)}`}
                detail={
                  <>
                    <span className="block">{seatText(seat, timeZone)}</span>
                    <span className="block">{seat.user.email}</span>
                  </>
                }
              />
            ),
          },
          {
            id: "actions",
            header: "Actions",
            hideHeader: true,
            align: "end",
            stacked: "end",
            cell: (seat) =>
              seat.role === "PARTNER" && seat.endedAt === null && isRunning(membership) ? (
                // Above the name's link, which covers the whole row on phones.
                <div className="relative">
                  <RemovePartnerButton seatId={seat.id} name={seat.user.name} />
                </div>
              ) : null,
          },
        ]}
      />
    </section>
  );
}

function inviteOutcome(invite: MembershipDetailInvite, timeZone: string): string {
  if (invite.acceptedAt) return `Accepted${invite.acceptedByName ? ` by ${invite.acceptedByName}` : ""}, ${formatLocal(invite.acceptedAt, timeZone)}`;
  if (invite.revokedAt) {
    const by = invite.revokedBySystem ? "the system when the membership ended" : (invite.revokedByName ?? "staff");
    return `Withdrawn by ${by}, ${formatLocal(invite.revokedAt, timeZone)}`;
  }
  return `Link works until ${formatLocal(invite.expiresAt, timeZone)}`;
}

function Invites({ detail }: { detail: MembershipDetail }) {
  const { invites, membership, timeZone } = detail;
  if (invites.length === 0) return null;
  return (
    <section>
      <SectionHeader title="Invites" />
      <DataTable
        label="Partner invites"
        look="rows"
        rows={invites}
        rowKey={(invite) => invite.id}
        columns={[
          {
            id: "invite",
            header: "Invite",
            grow: true,
            cell: (invite) => (
              <>
                <p className="font-medium">{invite.email}</p>
                <p className="text-sm text-muted-foreground">Sent {formatDay(invite.createdAt, timeZone)}</p>
                <p className="text-sm text-muted-foreground">{inviteOutcome(invite, timeZone)}</p>
              </>
            ),
          },
          { id: "status", header: "Status", stacked: "end", cell: (invite) => <InviteStatusBadge status={invite.status} /> },
          {
            id: "actions",
            header: "Actions",
            hideHeader: true,
            align: "end",
            cell: (invite) =>
              invite.status === "PENDING" && isRunning(membership) ? <RevokeInviteButton inviteId={invite.id} email={invite.email} /> : null,
          },
        ]}
      />
    </section>
  );
}

/** Without freezes, the section says so only where the plan could have some or a member would ask: on recurring plans. */
function Freezes({ detail, now }: { detail: MembershipDetail; now: Date }) {
  const { freezes, membership, timeZone } = detail;
  const running = isRunning(membership);
  if (freezes.length === 0) {
    if (membership.plan.billing !== "RECURRING") return null;
    return (
      <section>
        <SectionHeader title="Freezes" />
        <EmptyState title={membership.maxFreezeDaysPerYear === 0 ? `${membership.plan.name} can't be frozen` : "No freezes"} />
      </section>
    );
  }
  return (
    <section>
      <SectionHeader title="Freezes" />
      <DataTable
        label="Freezes"
        look="rows"
        rows={freezes}
        rowKey={(freeze) => freeze.id}
        columns={[
          {
            id: "freeze",
            header: "Freeze",
            grow: true,
            cell: (freeze) => (
              <>
                <p className="font-medium">{freezeDaysText(freeze, timeZone)}</p>
                <p className="text-sm text-muted-foreground">Reason: {FREEZE_CATEGORY_LABELS[freeze.category]}</p>
                <p className="text-sm text-muted-foreground">
                  Requested {formatDay(freeze.requestedAt, timeZone)} by {freeze.requestedByName}
                </p>
                {freeze.decidedAt ? (
                  <p className="text-sm text-muted-foreground">
                    Decided {formatDay(freeze.decidedAt, timeZone)}
                    {freeze.decidedByName ? ` by ${freeze.decidedByName}` : ""}
                  </p>
                ) : null}
                {freeze.reason ? <p className="text-sm text-muted-foreground">Rejected: {freeze.reason}</p> : null}
              </>
            ),
          },
          { id: "status", header: "Status", stacked: "end", cell: (freeze) => <FreezeStatusBadge status={freeze.status} /> },
          {
            id: "actions",
            header: "Actions",
            hideHeader: true,
            align: "end",
            cell: (freeze) => {
              if (running && freeze.status === "REQUESTED") {
                return (
                  <div className="flex flex-wrap gap-2">
                    <ApproveFreezeButton freezeId={freeze.id} context={` freeze, ${freezeDaysText(freeze, timeZone)}`} />
                    <RejectFreezeButton
                      freezeId={freeze.id}
                      context={` freeze, ${freezeDaysText(freeze, timeZone)}`}
                      description={`${freezeDaysText(freeze, timeZone)}. Rejecting leaves the membership as it is.`}
                    />
                  </div>
                );
              }
              if (running && freeze.status === "APPROVED" && canCancelFreeze(freeze, now)) {
                return (
                  <CancelFreezeButton
                    freezeId={freeze.id}
                    daysText={pluralDays(freezeDayCount(freeze, timeZone))}
                    rangeText={freezeDaysText(freeze, timeZone)}
                  />
                );
              }
              return null;
            },
          },
        ]}
      />
    </section>
  );
}

function Credits({ detail }: { detail: MembershipDetail }) {
  const { credits, timeZone } = detail;
  if (!credits) return null;
  return (
    <section>
      <SectionHeader title="Credits" note={`${credits.balance} left`} />
      {credits.entries.length === 0 ? (
        <EmptyState title="No credit changes yet" />
      ) : (
        <DataTable
          label="Credit ledger"
          rows={credits.entries}
          rowKey={(entry) => entry.id}
          columns={[
            { id: "when", header: "When", cell: (entry) => formatLocal(entry.createdAt, timeZone) },
            { id: "change", header: "Change", cell: (entry) => (entry.delta > 0 ? `+${entry.delta}` : `−${Math.abs(entry.delta)}`) },
            { id: "reason", header: "Reason", grow: true, cell: (entry) => <p>{CREDIT_REASON_LABELS[entry.reason]}</p> },
            { id: "by", header: "By", cell: (entry) => entry.actorName ?? "System" },
          ]}
        />
      )}
    </section>
  );
}

function detailItems({ membership: m, timeZone }: MembershipDetail): DetailItem[] {
  const items: DetailItem[] = [
    { term: "Source", value: MEMBERSHIP_SOURCE_LABELS[m.source] },
    { term: "Created", value: formatLocal(m.createdAt, timeZone) },
  ];
  if (m.createdByName) items.push({ term: "Created by", value: m.createdByName });
  if (m.storedStatus !== m.status) items.push({ term: "Stored as", value: membershipStatusLabel(m.storedStatus) });
  if (m.endedAt) items.push({ term: "Ended", value: formatLocal(m.endedAt, timeZone) });
  if (m.cancelAtPeriodEnd) items.push({ term: "Renewal", value: "Cancels at the period end" });
  return items;
}

type MembershipDetailProps = Pick<PageProps<"/admin/memberships/[id]">, "params" | "searchParams">;

/** One membership for the admin: extend, seats, invites, payments with corrections, freezes and credits; details and history beside them. */
export async function MembershipDetailView({ params, searchParams }: MembershipDetailProps) {
  const [{ id }, { auditPage }] = await Promise.all([params, searchParams]);
  await requirePageUser(membershipHref(id, parseListPage(auditPage)), "ADMIN");
  const detail = await getMembershipDetail(id, { auditPage });
  if (!detail) notFound();
  const now = new Date();
  const { membership, timeZone } = detail;

  return (
    <ActionResultsProvider>
      <PageHeader
        back={{ href: "/admin/memberships", label: "All memberships" }}
        title={membership.plan.name}
        description={<Standing detail={detail} now={now} />}
        actions={
          membership.extension ? (
            <ExtendButton
              membershipId={membership.id}
              planName={membership.plan.name}
              payer={membership.owner}
              extension={membership.extension}
              timeZone={timeZone}
            />
          ) : null
        }
      />
      <ActionResults />
      <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
        <div className="flex min-w-0 flex-col gap-7">
          <Seats detail={detail} />
          <Invites detail={detail} />
          <PaymentsSection
            payments={detail.payments}
            membership={{ status: membership.status, currentPeriodStart: membership.currentPeriodStart }}
            timeZone={timeZone}
            now={now}
          />
          <Freezes detail={detail} now={now} />
          <Credits detail={detail} />
        </div>
        <div className="flex min-w-0 flex-col gap-7">
          <Card size="lg">
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList look="rows" items={detailItems(detail)} />
            </CardContent>
          </Card>
          <HistorySection detail={detail} hrefFor={(target) => membershipHref(membership.id, target)} />
        </div>
      </div>
    </ActionResultsProvider>
  );
}
