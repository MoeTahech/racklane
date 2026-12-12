import type { ReactNode } from "react";
import { StatusPanel } from "@/components/status-panel";
import { FreezeStatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  canCancelFreeze,
  formatDay,
  formatPeriodEndDay,
  freezeDayCount,
  freezeDaysText,
  pluralDays,
  type PrimaryMemberAction,
} from "@/lib/memberships-ui/display";
import { FREEZE_CATEGORY_LABELS } from "@/lib/memberships-ui/labels";
import { freezeDisplayStatus } from "@/lib/services/memberships/rules";
import { MAX_FREEZE_DAYS } from "@/lib/services/memberships/schemas";
import type { MyFreeze, MyMembership } from "@/lib/services/memberships/queries";
import { formatLocal, isoDate, zonedParts } from "@/lib/time";
import {
  CancelFreezeButton,
  FreezeRequestDisclosure,
  InviteForm,
  InviteRowActions,
  LeaveMembershipButton,
  RemovePartnerButton,
} from "./membership-actions";

const FREEZE_INTRO = "Travelling or injured? Pause your membership and the days are added back to the end.";

type ManageProps = { membership: MyMembership; timeZone: string; now: Date };

function Subsection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** The owner's partner subsection shows a partner, a pending invite, the invite form, or why no partner can join yet. */
function hasPartnerSection(m: MyMembership): boolean {
  return (
    m.seat.role === "OWNER" &&
    (m.partners.length > 0 || m.pendingInvite !== null || m.canInvite || m.partnerAvailableFrom !== null || m.partnerCooldownOutlastsPeriod)
  );
}

function Partners({ membership, timeZone, primary }: ManageProps & { primary: boolean }) {
  const { partners, pendingInvite, canInvite, partnerAvailableFrom, partnerCooldownOutlastsPeriod } = membership;
  return (
    <Subsection title="Partner">
      {partners.map((partner) => (
        <div key={partner.seatId} className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium wrap-anywhere">{partner.name}</p>
            <p className="text-sm text-muted-foreground">Joined {formatDay(partner.joinedAt, timeZone)}</p>
          </div>
          <RemovePartnerButton seatId={partner.seatId} name={partner.name} />
        </div>
      ))}
      {pendingInvite ? (
        <div className="flex flex-col gap-2">
          <div className="min-w-0">
            <p className="font-medium wrap-anywhere">{pendingInvite.email}</p>
            <p className="text-sm text-muted-foreground">
              Invited, waiting to join. The link works until {formatLocal(pendingInvite.expiresAt, timeZone)}.
            </p>
          </div>
          <InviteRowActions inviteId={pendingInvite.id} email={pendingInvite.email} />
        </div>
      ) : canInvite ? (
        <InviteForm membershipId={membership.id} primary={primary} />
      ) : partnerAvailableFrom ? (
        <p className="text-sm text-muted-foreground">You can invite a new partner from {formatDay(partnerAvailableFrom, timeZone)}.</p>
      ) : partnerCooldownOutlastsPeriod ? (
        <p className="text-sm text-muted-foreground">A new partner can&apos;t join before this membership ends.</p>
      ) : null}
    </Subsection>
  );
}

type FreezeGroups = { open: MyFreeze[]; history: MyFreeze[] };

/** Open (requested, or approved and not over) freezes get a panel; the rest go in the history. */
function groupFreezes(freezes: readonly MyFreeze[], now: Date): FreezeGroups {
  const groups: FreezeGroups = { open: [], history: [] };
  for (const freeze of freezes) {
    const status = freezeDisplayStatus(freeze, now);
    (status === "REQUESTED" || status === "APPROVED" ? groups.open : groups.history).push(freeze);
  }
  return groups;
}

function openFreezeText(freeze: MyFreeze, membership: MyMembership, timeZone: string, now: Date): string {
  if (freeze.status === "REQUESTED") return "Waiting for front desk approval. Your end date moves when it is approved.";
  if (freeze.startsAt.getTime() <= now.getTime()) {
    return membership.seat.role === "OWNER" ? "In progress. A freeze can't be cancelled once it has started." : "In progress.";
  }
  return `Your end date has moved to ${formatPeriodEndDay(membership.currentPeriodEnd, timeZone)}.`;
}

function OpenFreezes({ freezes, membership, timeZone, now }: ManageProps & { freezes: readonly MyFreeze[] }) {
  const isOwner = membership.seat.role === "OWNER";
  return freezes.map((freeze) => (
    <StatusPanel
      key={freeze.id}
      badge={<FreezeStatusBadge status={freeze.status} />}
      title={`Freeze ${freezeDaysText(freeze, timeZone)}`}
      action={
        isOwner && canCancelFreeze(freeze, now) ? (
          <CancelFreezeButton
            freezeId={freeze.id}
            approved={freeze.status === "APPROVED"}
            daysText={pluralDays(freezeDayCount(freeze, timeZone))}
          />
        ) : undefined
      }
    >
      {openFreezeText(freeze, membership, timeZone, now)}
    </StatusPanel>
  ));
}

function FreezeHistory({ freezes, timeZone, now }: { freezes: readonly MyFreeze[]; timeZone: string; now: Date }) {
  if (freezes.length === 0) return null;
  return (
    <Subsection title="Freeze history">
      <ul className="flex flex-col gap-3">
        {freezes.map((freeze) => (
          <li key={freeze.id} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <FreezeStatusBadge status={freezeDisplayStatus(freeze, now)} />
              <span className="wrap-anywhere">{freezeDaysText(freeze, timeZone)}</span>
            </div>
            {freeze.category ? <p className="text-sm text-muted-foreground">Reason: {FREEZE_CATEGORY_LABELS[freeze.category]}</p> : null}
            {freeze.status === "REJECTED" && freeze.reason ? (
              <p className="text-sm text-muted-foreground wrap-anywhere">Rejected: {freeze.reason}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </Subsection>
  );
}

/** Why the owner can't request a freeze, when the plan has none or the days are used up. */
function freezeRequestLine({ freezeRequest, plan }: MyMembership): string | null {
  if (freezeRequest?.state === "not_on_plan") return `${plan.name} doesn't include freezes. Ask at the front desk about plans that do.`;
  if (freezeRequest?.state === "no_days_left") return `You've used your ${freezeRequest.capDays} freeze days for the last 12 months.`;
  return null;
}

function PaymentHistoryLink() {
  return (
    <a href="#payments" className={buttonVariants({ variant: "outline" })}>
      Payment history
    </a>
  );
}

function Actions({ membership, timeZone, primary, hasPayments }: ManageProps & { primary: PrimaryMemberAction; hasPayments: boolean }) {
  const paymentLink = hasPayments ? <PaymentHistoryLink /> : null;
  const { freezeRequest } = membership;

  if (membership.seat.role === "PARTNER") {
    return (
      <div className="flex flex-wrap gap-2">
        <LeaveMembershipButton membershipId={membership.id} planName={membership.plan.name} ownerName={membership.ownerName} />
        {paymentLink}
      </div>
    );
  }
  if (freezeRequest?.state === "available") {
    return (
      <FreezeRequestDisclosure
        primary={primary === "request_freeze"}
        actions={paymentLink}
        membershipId={membership.id}
        earliestStart={isoDate(zonedParts(freezeRequest.earliestStart, timeZone))}
        earliestLabel={formatDay(freezeRequest.earliestStart, timeZone)}
        maxDays={MAX_FREEZE_DAYS}
        daysLeft={freezeRequest.daysLeft}
        capDays={freezeRequest.capDays}
      />
    );
  }
  return paymentLink ? <div className="flex flex-wrap gap-2">{paymentLink}</div> : null;
}

/**
 * What the viewer can do with the current base membership: freezes (open ones as panels, the rest
 * as history), the partner, and the actions row. Nothing when there is nothing to show; the
 * Payment history link alone is not enough, since the history is further down the same page.
 */
export function ManageCard({
  membership,
  timeZone,
  now,
  primary,
  hasPayments,
}: ManageProps & { primary: PrimaryMemberAction; hasPayments: boolean }) {
  const isOwner = membership.seat.role === "OWNER";
  const { open, history } = groupFreezes(membership.freezes, now);
  const intro = isOwner ? (membership.freezeDays ? FREEZE_INTRO : null) : `Shared with you by ${membership.ownerName}.`;
  const requestLine = freezeRequestLine(membership);
  const partners = hasPartnerSection(membership);
  const canRequestFreeze = membership.freezeRequest?.state === "available";
  if (!intro && open.length === 0 && history.length === 0 && !requestLine && !partners && !canRequestFreeze) return null;

  return (
    <Card size="lg">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Manage
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {intro ? <p className="wrap-anywhere">{intro}</p> : null}
        <OpenFreezes freezes={open} membership={membership} timeZone={timeZone} now={now} />
        {requestLine ? <p className="text-sm text-muted-foreground wrap-anywhere">{requestLine}</p> : null}
        <FreezeHistory freezes={history} timeZone={timeZone} now={now} />
        {partners ? <Partners membership={membership} timeZone={timeZone} now={now} primary={primary === "send_invite"} /> : null}
        <Actions membership={membership} timeZone={timeZone} now={now} primary={primary} hasPayments={hasPayments} />
      </CardContent>
    </Card>
  );
}
