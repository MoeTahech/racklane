import { MembershipEndDetail } from "@/components/membership-end";
import { ProgressBar } from "@/components/progress-bar";
import { MembershipStatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { creditsText, formatPeriodEnd, periodProgress, periodText } from "@/lib/memberships-ui/display";
import type { AdminMembershipSummary } from "@/lib/services/memberships/queries";
import { isUsedUp } from "@/lib/services/memberships/rules";
import { ExtendButton, type Payer } from "../../memberships/extend-panel";

type CurrentMembershipProps = {
  membership: AdminMembershipSummary;
  member: Payer;
  /** The page's header already has the button that extends this one. */
  extendedAbove: boolean;
  timeZone: string;
  now: Date;
};

type StandingProps = { membership: AdminMembershipSummary; timeZone: string; now: Date };

/** Where a membership stands in its period; once its credits are used, that is what the bar and its text say. */
function Standing({ membership: m, timeZone, now }: StandingProps) {
  const progress = periodProgress(m, timeZone, now);
  const credits = m.creditBalance === null ? null : creditsText(m.creditBalance, m.plan.credits);
  if (progress.kind === "pass") {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-medium">{periodText(m, timeZone, now)}</p>
        {credits ? <p className="text-muted-foreground">{credits}</p> : null}
      </div>
    );
  }
  const usedUp = isUsedUp(m) ? credits : null;
  return (
    <div className="flex flex-col gap-2">
      {usedUp ? (
        <ProgressBar tone="over" label={`${m.plan.name} credits`} min={0} value={1} max={1} valueText={usedUp} />
      ) : (
        <ProgressBar label={`${m.plan.name} period`} value={progress.day} max={progress.totalDays} valueText={progress.valueText} />
      )}
      <p className="flex flex-wrap justify-between gap-x-4">
        <strong className="font-semibold">{usedUp ?? <MembershipEndDetail membership={m} timeZone={timeZone} now={now} />}</strong>{" "}
        <span className="text-muted-foreground">Ends {formatPeriodEnd(m.currentPeriodEnd, timeZone)}</span>
      </p>
      <p className="flex flex-wrap justify-between gap-x-4 text-muted-foreground">
        <span>
          Day {progress.day} of {progress.totalDays}, started {progress.started}
        </span>{" "}
        {credits && !usedUp ? <span>{credits}</span> : null}
      </p>
      {progress.freezeNote ? <p className="text-muted-foreground">{progress.freezeNote.text}</p> : null}
    </div>
  );
}

/** A running membership on the member's page: where it stands in its period, and the way to everything else about it. */
export function CurrentMembership({ membership: m, member, extendedAbove, timeZone, now }: CurrentMembershipProps) {
  return (
    <Card size="lg">
      <CardHeader className="items-center">
        <CardTitle role="heading" aria-level={2} className="wrap-anywhere">
          {m.plan.name}
        </CardTitle>
        <CardAction>
          <MembershipStatusBadge status={isUsedUp(m) ? "USED_UP" : m.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-2 text-[0.9375rem]">
        <Standing membership={m} timeZone={timeZone} now={now} />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="text-muted-foreground">
            {m.freezeDays ? (
              <p>
                {m.freezeDays.left} of {m.freezeDays.cap} freeze days left
              </p>
            ) : null}
            {m.seat.role === "PARTNER" ? (
              <p>
                Partner of <TextLink href={`/admin/members/${m.owner.id}`}>{m.owner.name}</TextLink>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <TextLink href={`/admin/memberships/${m.id}`} className="no-underline hover:underline">
              {m.plan.billing === "RECURRING" ? "Freezes and history" : "History"}
              <span className="sr-only"> of {m.plan.name}</span>
            </TextLink>
            {m.extension && !extendedAbove ? (
              <ExtendButton
                membershipId={m.id}
                planName={m.plan.name}
                payer={member}
                extension={m.extension}
                timeZone={timeZone}
                variant="outline"
                size="default"
                context={`, ${m.plan.name}`}
              />
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
