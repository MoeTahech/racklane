import type { ReactNode } from "react";
import { DetailList, type DetailItem } from "@/components/detail-list";
import { PassCard } from "@/components/pass-card";
import { ProgressBar } from "@/components/progress-bar";
import { StatValue } from "@/components/stat-tile";
import { MembershipStatusBadge } from "@/components/status-badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPeriodEnd, formatPeriodEndDay, periodProgress, pluralDays, type PeriodProgress } from "@/lib/memberships-ui/display";
import type { MyMembership } from "@/lib/services/memberships/queries";
import { cn } from "@/lib/utils";

type RunningPeriod = Extract<PeriodProgress, { kind: "period" }>;
type PassPeriod = Extract<PeriodProgress, { kind: "pass" }>;

function passHeadline({ isToday, day }: PassPeriod): string {
  return isToday ? "Today" : day;
}

function DaysLeft({ progress }: { progress: RunningPeriod }) {
  if (progress.isLastDay) return <StatValue size="pass-words">Last day</StatValue>;
  return (
    <span className="flex items-end gap-3">
      <StatValue size="pass">{progress.daysLeft}</StatValue>{" "}
      <span className="grid text-xl leading-tight font-semibold">
        <span>{progress.daysLeft === 1 ? "day" : "days"}</span> <span>left</span>
      </span>
    </span>
  );
}

function PeriodDate({ term, children, end = false }: { term: string; children: ReactNode; end?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-0.5", end && "shrink-0 text-right")}>
      <dt className="text-sm text-pass-muted">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const DATE = "text-[1.0625rem] font-semibold";

function RunningPeriodBody({ progress }: { progress: RunningPeriod }) {
  const { freezeNote: note, end } = progress;
  const frozen = note?.kind === "frozen" ? note : null;
  const day = `Day ${progress.day} of ${progress.totalDays}`;
  return (
    <>
      <p>
        <DaysLeft progress={progress} />
      </p>
      <div className="flex flex-col gap-2.5">
        <ProgressBar
          label="Membership period"
          value={progress.day}
          max={progress.totalDays}
          valueText={progress.valueText}
          look="ticks"
          added={frozen?.days}
        />
        <div className="flex flex-col gap-0.5">
          <p className="text-[0.9375rem] font-medium">{frozen ? frozen.text : day}</p>
          {note ? <p className="text-sm text-pass-muted">{frozen ? day : note.text}</p> : null}
        </div>
      </div>
      <dl className="flex justify-between gap-4 border-t border-foreground/24 pt-4">
        {frozen ? (
          <PeriodDate term="Frozen">
            <span className={DATE}>{frozen.dates}</span>
          </PeriodDate>
        ) : (
          <PeriodDate term="Started">
            <span className={DATE}>{progress.started}</span>
          </PeriodDate>
        )}
        <PeriodDate term={frozen ? "New last day" : "Ends"} end>
          <span className={DATE}>
            {end.day}
            <span className="sr-only">,</span>
          </span>{" "}
          <span className="block text-sm text-pass-muted">{end.time}</span>
        </PeriodDate>
      </dl>
    </>
  );
}

function PassBody({ progress }: { progress: PassPeriod }) {
  return (
    <div className="flex flex-col gap-3">
      <p>
        <StatValue size="pass-words">{passHeadline(progress)}</StatValue>
      </p>
      <p className={DATE}>Valid until {progress.until}</p>
    </div>
  );
}

type PeriodCardProps = {
  membership: Pick<MyMembership, "status" | "creditBalance">;
  progress: PeriodProgress;
  /** The viewer's name: the card is theirs, also a partner's. */
  memberName: string;
};

/**
 * The current base membership as the member's card: the status, days left, the bar and its dates, or a pass's day and
 * closing time; plus the credits left on a base plan with class credits. Blue while a freeze runs, with the freeze's days
 * at the end of the bar and its dates in place of the start.
 */
export function PeriodCard({ membership, progress, memberName }: PeriodCardProps) {
  const frozen = progress.kind === "period" && progress.freezeNote?.kind === "frozen";
  return (
    <PassCard tone={frozen ? "cold" : "warm"} name={memberName} badge={<MembershipStatusBadge status={membership.status} />}>
      {progress.kind === "pass" ? <PassBody progress={progress} /> : <RunningPeriodBody progress={progress} />}
      {membership.creditBalance !== null ? (
        <dl className="flex items-baseline justify-between gap-4 border-t border-foreground/24 pt-4">
          <dt className="text-sm text-pass-muted">Credits left</dt>
          <dd className={DATE}>{membership.creditBalance}</dd>
        </dl>
      ) : null}
    </PassCard>
  );
}

/**
 * An add-on (Class Pack, Class Trial): a compact period card with its credits left. A trial shows
 * the day it is valid until instead of a day count and bar: its 7 days start today, so "Day 1 of
 * 8" would contradict the offer's "valid 7 days".
 */
export function AddonPeriodCard({ membership, timeZone, now }: { membership: MyMembership; timeZone: string; now: Date }) {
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
