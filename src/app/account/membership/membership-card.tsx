import type { PrimaryMemberAction } from "@/lib/memberships-ui/display";
import type { MyMembership, MyPayment } from "@/lib/services/memberships/queries";
import { ManageCard } from "./manage-card";
import { PeriodCard } from "./period-card";
import { StatTiles } from "./stat-tiles";

type MembershipCardProps = {
  membership: MyMembership;
  /** The viewer's own payments; a partner has none on the membership. */
  payments: readonly MyPayment[];
  timeZone: string;
  now: Date;
  primary: PrimaryMemberAction;
};

/** The current base membership: its period card, the stat tiles and the Manage card. */
export function MembershipCard({ membership, payments, timeZone, now, primary }: MembershipCardProps) {
  return (
    <div className="flex flex-col gap-4">
      <PeriodCard membership={membership} timeZone={timeZone} now={now} />
      <StatTiles membership={membership} payments={payments} timeZone={timeZone} />
      <ManageCard membership={membership} timeZone={timeZone} now={now} primary={primary} hasPayments={payments.length > 0} />
    </div>
  );
}
