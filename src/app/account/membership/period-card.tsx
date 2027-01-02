import type { ReactNode } from "react";
import { PassCard } from "@/components/pass-card";
import { ProgressBar } from "@/components/progress-bar";
import { StatValue } from "@/components/stat-value";
import { MembershipStatusBadge } from "@/components/status-badge";
import type { PeriodProgress } from "@/lib/memberships-ui/display";
import type { MyMembership } from "@/lib/services/memberships/queries";
import { isUsedUp } from "@/lib/services/memberships/rules";
import { DaysCount } from "./days-count";

type RunningPeriod = Extract<PeriodProgress, { kind: "period" }>;
type PassPeriod = Extract<PeriodProgress, { kind: "pass" }>;

function DaysLeft({ progress, frozen }: { progress: RunningPeriod; frozen: boolean }) {
  const tone = frozen ? "ice" : "default";
  if (progress.isLastDay) {
    return (
      <StatValue size="pass-words" tone={tone}>
        Last day
      </StatValue>
    );
  }
  return (
    <span className="flex items-end gap-3">
      <StatValue size="pass" tone={tone}>
        <DaysCount days={progress.daysLeft} />
      </StatValue>{" "}
      <StatValue size="pass-unit" className="grid">
        <span>{progress.daysLeft === 1 ? "day" : "days"}</span> <span>left</span>
      </StatValue>
    </span>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return <dl className="flex flex-wrap gap-x-7.5 gap-y-1.5">{children}</dl>;
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="leading-snug">
      <dt className="text-sm text-pass-muted">{term}</dt>
      <dd className="text-[0.9375rem] font-semibold">{children}</dd>
    </div>
  );
}

function CreditsLeft({ balance }: { balance: number | null }) {
  return balance === null ? null : <Fact term="Credits left">{balance}</Fact>;
}

type BodyProps<P> = { progress: P; creditBalance: number | null };

function RunningPeriodBody({ progress, creditBalance }: BodyProps<RunningPeriod>) {
  const { freezeNote: note, end } = progress;
  const frozen = note?.kind === "frozen" ? note : null;
  return (
    <>
      <div className="flex flex-col gap-3.75">
        <p>
          <DaysLeft progress={progress} frozen={frozen !== null} />
        </p>
        <div className="flex flex-col gap-1.75">
          <ProgressBar
            label="Membership period"
            value={progress.day}
            max={progress.totalDays}
            valueText={progress.valueText}
            look="ticks"
            tone={frozen ? "ice" : "running"}
            className="max-w-100"
          />
          <div className="flex flex-wrap gap-x-3 text-sm">
            {frozen ? <p className="font-medium">{frozen.text}</p> : null}
            <p className={frozen ? "text-pass-muted" : "font-medium"}>
              Day {progress.day} of {progress.totalDays}
            </p>
            {note && !frozen ? <p className="text-pass-muted">{note.text}</p> : null}
          </div>
        </div>
      </div>
      <Facts>
        {frozen ? <Fact term="Frozen">{frozen.dates}</Fact> : <Fact term="Started">{progress.started}</Fact>}
        <Fact term={frozen ? "New last day" : "Ends"}>
          {end.day}, {end.time}
        </Fact>
        <CreditsLeft balance={creditBalance} />
      </Facts>
    </>
  );
}

function PassBody({ progress, creditBalance }: BodyProps<PassPeriod>) {
  return (
    <>
      <p>
        <StatValue size="pass-words">{progress.isToday ? "Today" : progress.day}</StatValue>
      </p>
      <div className="flex flex-col gap-2.5">
        <p className="font-semibold">Valid until {progress.until}</p>
        {creditBalance === null ? null : (
          <Facts>
            <CreditsLeft balance={creditBalance} />
          </Facts>
        )}
      </div>
    </>
  );
}

type PeriodCardProps = {
  membership: Pick<MyMembership, "status" | "creditBalance" | "plan">;
  progress: PeriodProgress;
  /** The viewer's name: the card is theirs, also a partner's. */
  memberName: string;
};

/**
 * The current base membership as the member's card: the status, days left, the bar and its dates, or a pass's day and
 * closing time; plus the credits left on a base plan with class credits. Blue while a freeze runs, with its dates in place
 * of the start.
 */
export function PeriodCard({ membership, progress, memberName }: PeriodCardProps) {
  const { creditBalance } = membership;
  const frozen = progress.kind === "period" && progress.freezeNote?.kind === "frozen";
  return (
    <PassCard
      tone={frozen ? "cold" : "warm"}
      name={memberName}
      badge={<MembershipStatusBadge status={isUsedUp(membership) ? "USED_UP" : membership.status} />}
    >
      {progress.kind === "pass" ? (
        <PassBody progress={progress} creditBalance={creditBalance} />
      ) : (
        <RunningPeriodBody progress={progress} creditBalance={creditBalance} />
      )}
    </PassCard>
  );
}
