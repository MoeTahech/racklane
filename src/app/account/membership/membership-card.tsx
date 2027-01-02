import { periodProgress, type PrimaryMemberAction } from "@/lib/memberships-ui/display";
import type { MyMembership, MyPayment } from "@/lib/services/memberships/queries";
import { ManageCards } from "./manage-card";
import { PeriodCard } from "./period-card";
import { StatTiles } from "./stat-tiles";

type MembershipCardProps = {
  membership: MyMembership;
  /** The viewer's name, on the card. */
  memberName: string;
  /** The viewer's own payments; a partner has none on the membership. */
  payments: readonly MyPayment[];
  timeZone: string;
  now: Date;
  primary: PrimaryMemberAction;
};

/** The current base membership: its period card with the stat tiles, then what the viewer can do with it. */
export function MembershipCard({ membership, memberName, payments, timeZone, now, primary }: MembershipCardProps) {
  const progress = periodProgress(membership, timeZone, now);
  const freezeNote = progress.kind === "period" ? progress.freezeNote : null;
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <div className="grid gap-3.5 lg:gap-5 lg:has-data-[slot=stat-tiles]:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <PeriodCard membership={membership} progress={progress} memberName={memberName} />
        <StatTiles membership={membership} payments={payments} timeZone={timeZone} />
      </div>
      <ManageCards
        membership={membership}
        timeZone={timeZone}
        now={now}
        primary={primary}
        startsAgain={freezeNote?.kind === "frozen" ? freezeNote.startsAgain : null}
        hasPayments={payments.length > 0}
      />
    </div>
  );
}
