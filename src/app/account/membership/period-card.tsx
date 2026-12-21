import { DetailList, type DetailItem } from "@/components/detail-list";
import { ProgressBar } from "@/components/progress-bar";
import { StatValue } from "@/components/stat-tile";
import { MembershipStatusBadge } from "@/components/status-badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPeriodEnd, formatPeriodEndDay, periodProgress, pluralDays, type PeriodProgress } from "@/lib/memberships-ui/display";
import type { MyMembership } from "@/lib/services/memberships/queries";

type PeriodCardProps = { membership: MyMembership; timeZone: string; now: Date };
type RunningPeriod = Extract<PeriodProgress, { kind: "period" }>;
type PassPeriod = Extract<PeriodProgress, { kind: "pass" }>;

const DATE_TERM = "text-xs font-semibold tracking-wider text-muted-foreground uppercase";

function passHeadline({ isToday, day }: PassPeriod): string {
  return isToday ? "Today" : day;
}

function DaysLeft({ progress }: { progress: RunningPeriod }) {
  if (progress.isLastDay) {
    return (
      <StatValue tone="link" size="lg">
        Last day
      </StatValue>
    );
  }
  return (
    <span className="flex items-baseline gap-3">
      <StatValue tone="link" size="lg">
        {progress.daysLeft}
      </StatValue>{" "}
      <span className="text-lg font-semibold">{progress.daysLeft === 1 ? "day" : "days"} left</span>
    </span>
  );
}

function RunningPeriodBody({ progress }: { progress: RunningPeriod }) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <p>
          <DaysLeft progress={progress} />
        </p>
        <p className="font-medium text-muted-foreground">
          Day {progress.day} of {progress.totalDays}
        </p>
      </div>
      <ProgressBar label="Membership period" value={progress.day} max={progress.totalDays} valueText={progress.valueText} />
      <dl className="flex justify-between gap-4">
        <div className="flex flex-col gap-1">
          <dt className={DATE_TERM}>Started</dt>
          <dd className="text-lg font-semibold">{progress.started}</dd>
        </div>
        <div className="flex flex-col gap-1 text-right">
          <dt className={DATE_TERM}>Ends</dt>
          <dd>
            <span className="text-lg font-semibold">
              {progress.end.day}
              <span className="hidden sm:inline">,</span>
            </span>{" "}
            <span className="block text-sm text-muted-foreground sm:inline">{progress.end.time}</span>
          </dd>
        </div>
      </dl>
      {progress.freezeNote ? <p className="text-sm text-muted-foreground">{progress.freezeNote.text}</p> : null}
    </>
  );
}

function PassBody({ progress }: { progress: PassPeriod }) {
  return (
    <div className="flex flex-col gap-2">
      <p>
        <StatValue tone="link" size="lg">
          {passHeadline(progress)}
        </StatValue>
      </p>
      <p className="text-lg font-semibold">Valid until {progress.until}</p>
    </div>
  );
}

/**
 * The current base membership's period: days left, the bar and its dates, or a pass's day and
 * closing time; plus the credits left on a base plan with class credits.
 */
export function PeriodCard({ membership, timeZone, now }: PeriodCardProps) {
  const progress = periodProgress(membership, timeZone, now);
  return (
    <Card size="lg">
      <CardContent className="flex flex-col gap-5">
        {progress.kind === "pass" ? <PassBody progress={progress} /> : <RunningPeriodBody progress={progress} />}
        {membership.creditBalance !== null ? <DetailList items={[{ term: "Credits left", value: membership.creditBalance }]} /> : null}
      </CardContent>
    </Card>
  );
}

/**
 * An add-on (Class Pack, Class Trial): a compact period card with its credits left. A trial shows
 * the day it is valid until instead of a day count and bar: its 7 days start today, so "Day 1 of
 * 8" would contradict the offer's "valid 7 days".
 */
export function AddonPeriodCard({ membership, timeZone, now }: PeriodCardProps) {
  const progress = periodProgress(membership, timeZone, now);
  const details: DetailItem[] = [];
  if (membership.creditBalance !== null) details.push({ term: "Credits left", value: membership.creditBalance });
  details.push({ term: "Ends", value: formatPeriodEnd(membership.currentPeriodEnd, timeZone) });
  const isTrial = membership.plan.trialKind !== null;

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={3} className="wrap-anywhere">
          {membership.plan.name}
        </CardTitle>
        <CardAction>
          <MembershipStatusBadge status={membership.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {progress.kind === "pass" ? (
          <p className="font-semibold">
            {passHeadline(progress)}, valid until {progress.until}
          </p>
        ) : isTrial ? (
          <p className="font-semibold">Valid until {formatPeriodEndDay(membership.currentPeriodEnd, timeZone)}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className="font-semibold">{progress.isLastDay ? "Last day" : `${pluralDays(progress.daysLeft)} left`}</p>
              <p className="text-sm text-muted-foreground">
                Day {progress.day} of {progress.totalDays}
              </p>
            </div>
            <ProgressBar
              label={`${membership.plan.name} period`}
              value={progress.day}
              max={progress.totalDays}
              valueText={progress.valueText}
            />
          </div>
        )}
        <DetailList items={details} />
      </CardContent>
    </Card>
  );
}
