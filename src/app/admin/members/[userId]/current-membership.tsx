import type { ReactNode } from "react";
import { ProgressBar } from "@/components/progress-bar";
import { MembershipStatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPeriodEnd, membershipEndText, periodProgress, periodText, type PeriodProgress } from "@/lib/memberships-ui/display";
import type { AdminMembershipSummary } from "@/lib/services/memberships/queries";
import { ExtendButton, type Payer } from "../../memberships/extend-panel";

type CurrentMembershipProps = {
  membership: AdminMembershipSummary;
  member: Payer;
  /** The page's header already has the button that extends this one. */
  extendedAbove: boolean;
  timeZone: string;
  now: Date;
};

function facts(m: AdminMembershipSummary, progress: PeriodProgress, timeZone: string): { term: string; value: ReactNode }[] {
  const items: { term: string; value: ReactNode }[] = [];
  if (progress.kind === "period") {
    items.push({ term: "Started", value: progress.started }, { term: "Ends", value: formatPeriodEnd(m.currentPeriodEnd, timeZone) });
  }
  if (m.freezeDays) items.push({ term: "Freeze days left", value: `${m.freezeDays.left} of ${m.freezeDays.cap}` });
  if (m.creditBalance !== null) items.push({ term: "Credits left", value: m.creditBalance });
  if (m.seat.role === "PARTNER") {
    items.push({ term: "Partner of", value: <TextLink href={`/admin/members/${m.owner.id}`}>{m.owner.name}</TextLink> });
  }
  return items;
}

/** A running membership on the member's page: where it stands in its period, and the way to everything else about it. */
export function CurrentMembership({ membership: m, member, extendedAbove, timeZone, now }: CurrentMembershipProps) {
  const progress = periodProgress(m, timeZone, now);
  const items = facts(m, progress, timeZone);
  return (
    <Card size="lg">
      <CardHeader className="items-center">
        <CardTitle role="heading" aria-level={2} className="wrap-anywhere">
          {m.plan.name}
        </CardTitle>
        <CardAction>
          <MembershipStatusBadge status={m.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 text-[0.9375rem]">
        {progress.kind === "period" ? (
          <div className="flex flex-col gap-2.5">
            <ProgressBar label={`${m.plan.name} period`} value={progress.day} max={progress.totalDays} valueText={progress.valueText} />
            <p className="flex flex-wrap justify-between gap-x-4">
              <span>
                Day {progress.day} of {progress.totalDays}
              </span>{" "}
              <strong className="font-semibold">{membershipEndText(m, timeZone, now).detail}</strong>
            </p>
            {progress.freezeNote ? <p className="text-muted-foreground">{progress.freezeNote.text}</p> : null}
          </div>
        ) : (
          <p>{periodText(m, timeZone, now)}</p>
        )}
        {items.length > 0 ? (
          <dl className="grid grid-cols-2 gap-4 border-t pt-5 sm:grid-cols-3">
            {items.map(({ term, value }) => (
              <div key={term} className="min-w-0">
                <dt className="text-sm text-muted-foreground">{term}</dt>
                <dd className="font-medium wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TextLink href={`/admin/memberships/${m.id}`} className="no-underline hover:underline">
            Freezes, seats and history<span className="sr-only"> of {m.plan.name}</span>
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
      </CardContent>
    </Card>
  );
}
