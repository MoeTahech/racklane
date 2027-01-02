import type { ReactNode } from "react";
import { SidePanel, SidePanelLine, SidePanelLines, SidePanelPart } from "@/components/side-panel";
import { FreezeStatusBadge, MembershipStatusBadge } from "@/components/status-badge";
import type { TrialKind } from "@/generated/prisma/client";
import {
  addOnLines,
  canCancelFreeze,
  closingText,
  formatDay,
  formatPeriodEndDay,
  freezeDayCount,
  freezeDaysText,
  pluralDays,
  type FreezeGroups,
  type PrimaryMemberAction,
} from "@/lib/memberships-ui/display";
import { FREEZE_INTRO, TRIAL_KIND_LABELS } from "@/lib/memberships-ui/labels";
import type { FreezeDays, MyFreeze, MyMembership } from "@/lib/services/memberships/queries";
import { isUsedUp, periodLastDay } from "@/lib/services/memberships/rules";
import { MAX_FREEZE_DAYS } from "@/lib/services/memberships/schemas";
import type { TrialEligibility } from "@/lib/services/memberships/trials";
import { formatLocal, isoDate, zonedParts } from "@/lib/time";
import {
  CancelFreezeButton,
  FreezeRequestButton,
  InviteForm,
  InviteRowActions,
  LeaveMembershipButton,
  RemovePartnerButton,
  StartTrialButton,
} from "./membership-actions";

function Text({ children }: { children: ReactNode }) {
  return <p className="wrap-anywhere text-muted-foreground">{children}</p>;
}

function SmallText({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

// ─── Freezes ─────────────────────────────────────────────────────────────────

function hasFreezePart(m: MyMembership, { running, open }: FreezeGroups<MyFreeze>): boolean {
  return running || open.length > 0 || m.freezeRequest !== null || m.freezeDays !== null;
}

/** What to say about freezes, but for an open one: why the owner can or can't ask for one. */
function freezeText(m: MyMembership, { running, open }: FreezeGroups<MyFreeze>): string | null {
  const { freezeRequest: request, plan } = m;
  if (request?.state === "available") return FREEZE_INTRO;
  if (request?.state === "not_on_plan") return `${plan.name} doesn't include freezes. Ask at the front desk about plans that do.`;
  if (request?.state === "no_days_left") return `You've used your ${request.capDays} freeze days for the last 12 months.`;
  // The read model reports no request at all when the earliest start is past the period's end.
  if (m.freezeDays && !running && open.length === 0) return "A freeze can't start any more before this membership ends.";
  return null;
}

function FreezeDaysLeft({ freezeDays: { left, cap, pendingDays } }: { freezeDays: FreezeDays }) {
  return (
    <div>
      <p className="text-muted-foreground">
        <span className="font-semibold text-foreground">
          {left} of {cap}
        </span>{" "}
        freeze days left (per 12 months)
      </p>
      {pendingDays > 0 ? <SmallText>{pluralDays(pendingDays)} waiting for approval</SmallText> : null}
    </div>
  );
}

function openFreezeText(freeze: MyFreeze, membership: MyMembership, timeZone: string): string {
  if (freeze.status === "REQUESTED") return "Waiting for front desk approval. Your end date moves when it is approved.";
  return `Your end date has moved to ${formatPeriodEndDay(membership.currentPeriodEnd, timeZone)}.`;
}

/** A freeze that is requested, or approved and still ahead, with the owner's button to cancel it. */
function OpenFreeze({ freeze, membership, timeZone, now }: { freeze: MyFreeze; membership: MyMembership; timeZone: string; now: Date }) {
  return (
    <div data-slot="open-freeze" className="flex flex-col items-start gap-1.5">
      <FreezeStatusBadge status={freeze.status} />
      <p className="font-semibold wrap-anywhere">Freeze {freezeDaysText(freeze, timeZone)}</p>
      <SmallText>{openFreezeText(freeze, membership, timeZone)}</SmallText>
      {membership.seat.role === "OWNER" && canCancelFreeze(freeze, now) ? (
        <CancelFreezeButton
          freezeId={freeze.id}
          approved={freeze.status === "APPROVED"}
          daysText={pluralDays(freezeDayCount(freeze, timeZone))}
        />
      ) : null}
    </div>
  );
}

type PartProps = { membership: MyMembership; timeZone: string; now: Date; primary: PrimaryMemberAction };

/** Everything about freezes but the past ones: the running one, the button to request one or why there is none, and an open one. */
function FreezePart({ membership, timeZone, now, primary, groups, startsAgain }: PartProps & { groups: FreezeGroups<MyFreeze>; startsAgain: string | null }) {
  const { freezeRequest: request, freezeDays } = membership;
  const text = freezeText(membership, groups);
  return (
    <SidePanelPart title={startsAgain !== null ? "On a break" : request?.state === "available" ? "Need a break?" : "Freezes"}>
      {startsAgain !== null ? <Text>Your membership starts again on {startsAgain}. See you then!</Text> : text ? <Text>{text}</Text> : null}
      {groups.open.map((freeze) => (
        <OpenFreeze key={freeze.id} freeze={freeze} membership={membership} timeZone={timeZone} now={now} />
      ))}
      {freezeDays ? <FreezeDaysLeft freezeDays={freezeDays} /> : null}
      {startsAgain !== null && membership.seat.role === "OWNER" ? (
        <SmallText>A freeze can&apos;t be cancelled once it has started.</SmallText>
      ) : null}
      {request?.state === "available" ? (
        <div>
          <FreezeRequestButton
            primary={primary === "request_freeze"}
            membershipId={membership.id}
            earliestStart={isoDate(zonedParts(request.earliestStart, timeZone))}
            earliestLabel={formatDay(request.earliestStart, timeZone)}
            membershipLastDay={periodLastDay(membership.currentPeriodEnd, timeZone)}
            maxDays={MAX_FREEZE_DAYS}
            daysLeft={request.daysLeft}
          />
        </div>
      ) : null}
    </SidePanelPart>
  );
}

// ─── The partner ─────────────────────────────────────────────────────────────

/** The owner sees a partner, a pending invite, the invite form, or why no partner can join yet. */
function hasPartnerPart(m: MyMembership): boolean {
  if (m.seat.role === "PARTNER") return true;
  return m.partners.length > 0 || m.pendingInvite !== null || m.canInvite || m.partnerAvailableFrom !== null || m.partnerCooldownOutlastsPeriod;
}

function OwnerPartners({ membership, timeZone, primary }: Omit<PartProps, "now">) {
  const { partners, pendingInvite, canInvite, partnerAvailableFrom, partnerCooldownOutlastsPeriod } = membership;
  return (
    <>
      {partners.map((partner) => (
        <div key={partner.seatId} className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 leading-snug">
            <p className="font-semibold wrap-anywhere">{partner.name}</p>
            <SmallText>Joined {formatDay(partner.joinedAt, timeZone)}</SmallText>
          </div>
          <RemovePartnerButton seatId={partner.seatId} name={partner.name} />
        </div>
      ))}
      {pendingInvite ? (
        <>
          <div className="leading-snug">
            <p className="font-semibold wrap-anywhere">{pendingInvite.email}</p>
            <SmallText>Invited, waiting to join. The link works until {formatLocal(pendingInvite.expiresAt, timeZone)}.</SmallText>
          </div>
          <InviteRowActions inviteId={pendingInvite.id} email={pendingInvite.email} />
        </>
      ) : canInvite ? (
        <InviteForm membershipId={membership.id} primary={primary === "send_invite"} />
      ) : partnerAvailableFrom ? (
        <Text>You can invite a new partner from {formatDay(partnerAvailableFrom, timeZone)}.</Text>
      ) : partnerCooldownOutlastsPeriod ? (
        <Text>A new partner can&apos;t join before this membership ends.</Text>
      ) : null}
    </>
  );
}

/** The other seat of a shared membership: the owner manages it, a partner sees whose membership it is and can leave. */
function PartnerPart({ membership, timeZone, primary }: Omit<PartProps, "now">) {
  if (membership.seat.role === "PARTNER") {
    return (
      <SidePanelPart title="Shared membership">
        <Text>Shared with you by {membership.ownerName}.</Text>
        <div>
          <LeaveMembershipButton membershipId={membership.id} planName={membership.plan.name} ownerName={membership.ownerName} />
        </div>
      </SidePanelPart>
    );
  }
  return (
    <SidePanelPart title="Partner">
      <OwnerPartners membership={membership} timeZone={timeZone} primary={primary} />
    </SidePanelPart>
  );
}

// ─── Trials ──────────────────────────────────────────────────────────────────

export type TrialOffer = { kind: TrialKind; eligibility: TrialEligibility };

/** What a trial is, or why it can't start now, and the question asked before it starts. */
export function trialCopy(kind: TrialKind, eligibility: TrialEligibility, timeZone: string) {
  const label = TRIAL_KIND_LABELS[kind];
  if (!eligibility.eligible) {
    return {
      summary:
        eligibility.reason === "EMAIL_NOT_VERIFIED"
          ? `Verify your email address to start your ${label}. We emailed you a link.`
          : `The gym is closed for the rest of today, so your ${label} can't start now. Try again on a day it's open.`,
      dialog: null,
    };
  }
  const title = `Start your ${label} now?`;
  if (kind === "GYM") {
    const until = closingText(eligibility.endsAt, timeZone);
    return {
      summary: `Train today, free, until ${until}`,
      dialog: { title, description: `It's valid today until ${until} and can be used once.` },
    };
  }
  const until = formatPeriodEndDay(eligibility.endsAt, timeZone);
  return {
    summary: "1 free class, valid 7 days",
    dialog: { title, description: `You get 1 class credit, valid 7 days (until ${until}). It can be used once.` },
  };
}

function TrialLine({ offer: { kind, eligibility }, timeZone, primary }: { offer: TrialOffer; timeZone: string; primary: PrimaryMemberAction }) {
  const { summary, dialog } = trialCopy(kind, eligibility, timeZone);
  return (
    <SidePanelLine
      title={TRIAL_KIND_LABELS[kind]}
      details={[summary]}
      end={dialog ? <StartTrialButton kind={kind} primary={primary === `start_trial:${kind}`} {...dialog} /> : undefined}
    />
  );
}

// ─── The panel ───────────────────────────────────────────────────────────────

export type PanelContent = {
  /** The current base membership. */
  base: MyMembership | null;
  groups: FreezeGroups<MyFreeze>;
  addOns: readonly MyMembership[];
  offers: readonly TrialOffer[];
};

/** Whether the panel has anything to say; without it the card takes the whole width. */
export function hasPanel({ base, groups, addOns, offers }: PanelContent): boolean {
  return addOns.length > 0 || offers.length > 0 || (base !== null && (hasFreezePart(base, groups) || hasPartnerPart(base)));
}

type MembershipPanelProps = PanelContent & {
  /** The day a running freeze is over, in words. */
  startsAgain: string | null;
  primary: PrimaryMemberAction;
  timeZone: string;
  now: Date;
};

/** What the member can do beside their card: freezes, the other seat, then the add-ons and the trials with a line each. */
export function MembershipPanel({ base, groups, addOns, offers, startsAgain, primary, timeZone, now }: MembershipPanelProps) {
  return (
    <SidePanel>
      {base && hasFreezePart(base, groups) ? (
        <FreezePart membership={base} timeZone={timeZone} now={now} primary={primary} groups={groups} startsAgain={startsAgain} />
      ) : null}
      {base && hasPartnerPart(base) ? <PartnerPart membership={base} timeZone={timeZone} primary={primary} /> : null}
      {addOns.length > 0 || offers.length > 0 ? (
        <SidePanelLines>
          {addOns.map((addOn) => (
            <SidePanelLine
              key={addOn.id}
              title={addOn.plan.name}
              details={addOnLines(addOn, timeZone, now)}
              end={<MembershipStatusBadge status={isUsedUp(addOn) ? "USED_UP" : addOn.status} />}
            />
          ))}
          {offers.map((offer) => (
            <TrialLine key={offer.kind} offer={offer} timeZone={timeZone} primary={primary} />
          ))}
        </SidePanelLines>
      ) : null}
    </SidePanel>
  );
}
