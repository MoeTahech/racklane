import type { ReactNode } from "react";
import { LeadRow } from "@/components/lead-row";
import { StatusPanel } from "@/components/status-panel";
import { FreezeStatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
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

type ManageProps = { membership: MyMembership; timeZone: string; now: Date };

/** A card's title and what it says, for the row with its buttons. */
function Lead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex max-w-xl flex-col gap-1.5">
      <CardTitle role="heading" aria-level={2}>
        {title}
      </CardTitle>
      {children}
    </div>
  );
}

function LeadText({ children }: { children: ReactNode }) {
  return <p className="text-base text-muted-foreground wrap-anywhere">{children}</p>;
}

function PaymentHistoryLink() {
  return (
    <a href="#payments" className={buttonVariants({ variant: "outline" })}>
      Payment history
    </a>
  );
}

// ─── Freezes ─────────────────────────────────────────────────────────────────

type FreezeGroups = { running: boolean; open: MyFreeze[]; history: MyFreeze[] };

/**
 * Open freezes (requested, or approved and still ahead) get a panel and past ones go in the history. The one that is
 * running is the card itself, "On a break".
 */
function groupFreezes(freezes: readonly MyFreeze[], now: Date): FreezeGroups {
  const groups: FreezeGroups = { running: false, open: [], history: [] };
  for (const freeze of freezes) {
    const status = freezeDisplayStatus(freeze, now);
    if (status === "APPROVED" && freeze.startsAt.getTime() <= now.getTime()) groups.running = true;
    else if (status === "REQUESTED" || status === "APPROVED") groups.open.push(freeze);
    else groups.history.push(freeze);
  }
  return groups;
}

function openFreezeText(freeze: MyFreeze, membership: MyMembership, timeZone: string): string {
  if (freeze.status === "REQUESTED") return "Waiting for front desk approval. Your end date moves when it is approved.";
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
      {openFreezeText(freeze, membership, timeZone)}
    </StatusPanel>
  ));
}

function FreezeHistory({ freezes, timeZone, now }: { freezes: readonly MyFreeze[]; timeZone: string; now: Date }) {
  if (freezes.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 border-t pt-4">
      <h3 className="text-sm font-semibold text-foreground">Freeze history</h3>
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
    </section>
  );
}

/** Why the owner can't request a freeze, when the plan has none or the days are used up. */
function freezeRequestLine({ freezeRequest, plan }: MyMembership): string | null {
  if (freezeRequest?.state === "not_on_plan") return `${plan.name} doesn't include freezes. Ask at the front desk about plans that do.`;
  if (freezeRequest?.state === "no_days_left") return `You've used your ${freezeRequest.capDays} freeze days for the last 12 months.`;
  return null;
}

type FreezeCardProps = ManageProps & {
  groups: FreezeGroups;
  /** The day a running freeze is over, in words. */
  startsAgain: string | null;
  primary: boolean;
  paymentLink: ReactNode;
};

function FreezeLead({ membership, startsAgain }: Pick<FreezeCardProps, "membership" | "startsAgain">) {
  if (startsAgain !== null) {
    return (
      <Lead title="On a break">
        <LeadText>Your membership starts again on {startsAgain}. See you then!</LeadText>
        {membership.seat.role === "OWNER" ? (
          <p className="text-sm text-muted-foreground">A freeze can&apos;t be cancelled once it has started.</p>
        ) : null}
      </Lead>
    );
  }
  if (membership.freezeRequest?.state === "available") {
    return (
      <Lead title="Need a break?">
        <LeadText>Travelling or injured? Pause your membership and the days are added back to the end.</LeadText>
      </Lead>
    );
  }
  const requestLine = freezeRequestLine(membership);
  return <Lead title="Freezes">{requestLine ? <LeadText>{requestLine}</LeadText> : null}</Lead>;
}

/** Everything about freezes: the running one, the request form or why there is none, an open one with its Cancel, and past ones. */
function FreezeCard({ membership, timeZone, now, groups, startsAgain, primary, paymentLink }: FreezeCardProps) {
  const { freezeRequest } = membership;
  const lead = <FreezeLead membership={membership} startsAgain={startsAgain} />;
  return (
    <Card size="lg">
      <CardContent className="flex flex-col gap-5">
        {freezeRequest?.state === "available" ? (
          <FreezeRequestDisclosure
            lead={lead}
            primary={primary}
            actions={paymentLink}
            membershipId={membership.id}
            earliestStart={isoDate(zonedParts(freezeRequest.earliestStart, timeZone))}
            earliestLabel={formatDay(freezeRequest.earliestStart, timeZone)}
            maxDays={MAX_FREEZE_DAYS}
            daysLeft={freezeRequest.daysLeft}
            capDays={freezeRequest.capDays}
          />
        ) : (
          <LeadRow lead={lead}>{paymentLink}</LeadRow>
        )}
        <OpenFreezes freezes={groups.open} membership={membership} timeZone={timeZone} now={now} />
        <FreezeHistory freezes={groups.history} timeZone={timeZone} now={now} />
      </CardContent>
    </Card>
  );
}

// ─── The partner ─────────────────────────────────────────────────────────────

/** The owner sees a partner, a pending invite, the invite form, or why no partner can join yet. */
function hasPartnerCard(m: MyMembership): boolean {
  if (m.seat.role === "PARTNER") return true;
  return m.partners.length > 0 || m.pendingInvite !== null || m.canInvite || m.partnerAvailableFrom !== null || m.partnerCooldownOutlastsPeriod;
}

function OwnerPartners({ membership, timeZone, primary }: { membership: MyMembership; timeZone: string; primary: boolean }) {
  const { partners, pendingInvite, canInvite, partnerAvailableFrom, partnerCooldownOutlastsPeriod } = membership;
  return (
    <>
      {partners.map((partner) => (
        <div key={partner.seatId} className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-base font-medium wrap-anywhere">{partner.name}</p>
            <p className="text-sm text-muted-foreground">Joined {formatDay(partner.joinedAt, timeZone)}</p>
          </div>
          <RemovePartnerButton seatId={partner.seatId} name={partner.name} />
        </div>
      ))}
      {pendingInvite ? (
        <LeadRow
          lead={
            <>
              <p className="text-base font-medium wrap-anywhere">{pendingInvite.email}</p>
              <p className="text-sm text-muted-foreground">
                Invited, waiting to join. The link works until {formatLocal(pendingInvite.expiresAt, timeZone)}.
              </p>
            </>
          }
        >
          <InviteRowActions inviteId={pendingInvite.id} email={pendingInvite.email} />
        </LeadRow>
      ) : canInvite ? (
        <InviteForm membershipId={membership.id} primary={primary} />
      ) : partnerAvailableFrom ? (
        <LeadText>You can invite a new partner from {formatDay(partnerAvailableFrom, timeZone)}.</LeadText>
      ) : partnerCooldownOutlastsPeriod ? (
        <LeadText>A new partner can&apos;t join before this membership ends.</LeadText>
      ) : null}
    </>
  );
}

type PartnerCardProps = { membership: MyMembership; timeZone: string; primary: boolean; paymentLink: ReactNode };

/** The other seat of a shared membership: the owner manages it, a partner sees whose membership it is and can leave. */
function PartnerCard({ membership, timeZone, primary, paymentLink }: PartnerCardProps) {
  if (membership.seat.role === "PARTNER") {
    return (
      <Card size="lg">
        <CardContent>
          <LeadRow
            lead={
              <Lead title="Shared membership">
                <LeadText>Shared with you by {membership.ownerName}.</LeadText>
              </Lead>
            }
          >
            <LeaveMembershipButton membershipId={membership.id} planName={membership.plan.name} ownerName={membership.ownerName} />
            {paymentLink}
          </LeadRow>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card size="lg">
      <CardContent className="flex flex-col gap-4">
        <LeadRow lead={<Lead title="Partner" />}>{paymentLink}</LeadRow>
        <OwnerPartners membership={membership} timeZone={timeZone} primary={primary} />
      </CardContent>
    </Card>
  );
}

/**
 * What the viewer can do with the current base membership: a card for freezes and one for the other seat, each only
 * when it has something to say. The Payment history link goes into the first of them, and alone is not enough
 * for a card, since the history is further down the same page.
 */
export function ManageCards({
  membership,
  timeZone,
  now,
  primary,
  startsAgain,
  hasPayments,
}: ManageProps & { primary: PrimaryMemberAction; startsAgain: string | null; hasPayments: boolean }) {
  const groups = groupFreezes(membership.freezes, now);
  const hasFreezeCard = groups.running || groups.open.length > 0 || groups.history.length > 0 || membership.freezeRequest !== null;
  const paymentLink = hasPayments ? <PaymentHistoryLink /> : null;
  return (
    <>
      {hasFreezeCard ? (
        <FreezeCard
          membership={membership}
          timeZone={timeZone}
          now={now}
          groups={groups}
          startsAgain={startsAgain}
          primary={primary === "request_freeze"}
          paymentLink={paymentLink}
        />
      ) : null}
      {hasPartnerCard(membership) ? (
        <PartnerCard
          membership={membership}
          timeZone={timeZone}
          primary={primary === "send_invite"}
          paymentLink={hasFreezeCard ? null : paymentLink}
        />
      ) : null}
    </>
  );
}
