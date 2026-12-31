import { ClockIcon } from "lucide-react";
import { membershipEndText, membershipRowText } from "@/lib/memberships-ui/display";
import { periodLastDay } from "@/lib/services/memberships/rules";
import { formatLocalDateWithWeekday } from "@/lib/time";

type RowEnd = Parameters<typeof membershipEndText>[0];
type Moment = { timeZone: string; now: Date };

/** How long a membership in its last 7 days still runs: "3 days left" in yellow, with a small clock, never on two lines. */
export function EndsSoon({ children }: { children: string }) {
  return (
    <span data-slot="ends-soon" className="inline-flex items-center gap-1.25 font-semibold whitespace-nowrap text-warning">
      <ClockIcon aria-hidden className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

/** What a membership's end means today ("54 days left"), yellow in its last 7 days; nothing when there is nothing to say. */
export function MembershipEndDetail({ membership, timeZone, now }: { membership: RowEnd } & Moment) {
  const { detail, soon } = membershipEndText(membership, timeZone, now);
  return soon && detail ? <EndsSoon>{detail}</EndsSoon> : detail;
}

/** The "Ends" cell of an admin list: the day, with its weekday where that helps, and below it what that means today. */
export function MembershipEndCell({ membership, timeZone, now, weekday = false }: { membership: RowEnd; weekday?: boolean } & Moment) {
  const { day, detail } = membershipEndText(membership, timeZone, now);
  return (
    <>
      <p className="font-medium">{weekday ? formatLocalDateWithWeekday(periodLastDay(membership.currentPeriodEnd, timeZone)) : day}</p>
      {detail ? (
        <p className="text-sm text-muted-foreground">
          <MembershipEndDetail membership={membership} timeZone={timeZone} now={now} />
        </p>
      ) : null}
    </>
  );
}

/** The second line of a list row on a phone: the plan and its end, or in the last 7 days only how long it still runs. */
export function MembershipRowDetail({ membership, timeZone, now }: { membership: RowEnd & { planName: string } } & Moment) {
  const { detail, soon } = membershipEndText(membership, timeZone, now);
  return soon && detail ? <EndsSoon>{detail}</EndsSoon> : membershipRowText(membership, timeZone, now);
}
