import { EmptyState } from "@/components/empty-state";
import { periodProgress, type PrimaryMemberAction } from "@/lib/memberships-ui/display";
import { cn } from "@/lib/utils";
import { hasPanel, MembershipPanel, type PanelContent } from "./membership-panel";
import { PeriodCard } from "./period-card";

type MembershipOverviewProps = PanelContent & {
  /** The viewer's name, on the card. */
  memberName: string;
  /** They had a membership before, which is over. */
  hadMembership: boolean;
  timeZone: string;
  now: Date;
  primary: PrimaryMemberAction;
};

/**
 * The top of the page: the current base membership's card, or that there is none, and beside it what the viewer can do. The
 * two are as high as each other, but the card doesn't grow with an opened form.
 */
export function MembershipOverview({ memberName, hadMembership, timeZone, now, primary, ...content }: MembershipOverviewProps) {
  const { base, addOns, offers } = content;
  const progress = base ? periodProgress(base, timeZone, now) : null;
  const freezeNote = progress?.kind === "period" ? progress.freezeNote : null;
  const main =
    base && progress ? (
      <PeriodCard membership={base} progress={progress} memberName={memberName} />
    ) : addOns.length === 0 ? (
      <EmptyState
        headingLevel={2}
        title={hadMembership ? "No current membership" : "No membership yet"}
        description={offers.length > 0 ? "Start a free trial, or visit the front desk to join." : "Visit the front desk to join."}
      />
    ) : null;
  const panel = hasPanel(content);

  return (
    <div
      data-slot="membership-overview"
      data-rises
      className={cn("grid gap-4", main && panel && "md:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] md:has-data-expanded:items-start")}
    >
      {main}
      {panel ? (
        <MembershipPanel
          {...content}
          startsAgain={freezeNote?.kind === "frozen" ? freezeNote.startsAgain : null}
          primary={primary}
          timeZone={timeZone}
          now={now}
        />
      ) : null}
    </div>
  );
}
