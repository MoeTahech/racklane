import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { EmptyState } from "@/components/empty-state";
import { Fold } from "@/components/fold";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { PlanGroups } from "@/components/plan-groups";
import type { TrialKind } from "@/generated/prisma/client";
import { requirePageUser } from "@/lib/auth/session";
import { changePlanOptions, changePlanText, groupFreezes, primaryMemberAction } from "@/lib/memberships-ui/display";
import { planGroups } from "@/lib/memberships-ui/plan-builder";
import {
  getMyMemberships,
  getMyTrialEligibility,
  listJoinablePlans,
  type JoinablePlan,
  type MyMembershipsView,
} from "@/lib/services/memberships/queries";
import type { TrialEligibility } from "@/lib/services/memberships/trials";
import { PastMemberships, PaymentHistory } from "./membership-history";
import { MembershipOverview } from "./membership-overview";
import type { TrialOffer } from "./membership-panel";
import { PastFreezes } from "./past-freezes";

const TRIAL_KINDS: readonly TrialKind[] = ["GYM", "CLASS"];

/** Eligible trials, and the two reasons worth explaining; any other reason hides the trial. */
function visibleTrials(trials: Record<TrialKind, TrialEligibility>): TrialOffer[] {
  return TRIAL_KINDS.map((kind) => ({ kind, eligibility: trials[kind] })).filter(
    ({ eligibility }) =>
      eligibility.eligible || eligibility.reason === "CLOSED_FOR_TODAY" || eligibility.reason === "EMAIL_NOT_VERIFIED",
  );
}

function JoinAtFrontDesk({ plans }: { plans: readonly JoinablePlan[] }) {
  return (
    <section>
      <SectionHeader title="Join at the front desk" description="Visit the front desk to join. They'll set up your membership there." />
      {plans.length === 0 ? (
        <EmptyState title="No plans on offer right now" description="Ask at the front desk about joining." />
      ) : (
        <PlanGroups groups={planGroups(plans, null)} />
      )}
    </section>
  );
}

/** The plans a member can switch to beside their own, from `changePlanOptions`; nothing when there are none. */
export function ChangePlan({ plans, yourPlanId }: { plans: readonly JoinablePlan[]; yourPlanId: string }) {
  if (plans.length === 0) return null;
  return (
    <Fold title="Change plan" note={changePlanText(plans.filter((plan) => plan.id !== yourPlanId))}>
      <PlanGroups groups={planGroups(plans, yourPlanId)} />
      <p className="text-sm text-muted-foreground">
        To change plan, visit the front desk. Days left on your current plan aren&apos;t refunded.
      </p>
    </Fold>
  );
}

export type MembershipContentProps = {
  view: MyMembershipsView;
  /** The signed-in member's own name. */
  memberName: string;
  trials: Record<TrialKind, TrialEligibility>;
  plans: readonly JoinablePlan[];
  now: Date;
};

/**
 * The page below the site header. The `<h1>` is the current base plan's name with the eyebrow
 * inside it (decision 13), or "Membership" without one. The services allow one open base seat.
 */
export function MembershipContent({
  view: { timeZone, current, past, payments },
  memberName,
  trials,
  plans,
  now,
}: MembershipContentProps) {
  const base = current.find((membership) => membership.plan.type === "BASE") ?? null;
  const groups = groupFreezes(base?.freezes ?? [], now);

  return (
    <ActionResultsProvider>
      {base ? <PageHeader eyebrow="Your membership" title={base.plan.name} /> : <PageHeader title="Membership" />}
      <ActionResults />
      <div data-rises className="flex flex-col gap-5">
        <MembershipOverview
          base={base}
          groups={groups}
          addOns={current.filter((membership) => membership.plan.type === "ADDON")}
          offers={visibleTrials(trials)}
          memberName={memberName}
          hadMembership={past.length > 0}
          timeZone={timeZone}
          now={now}
          primary={primaryMemberAction({ current, trials })}
        />
        {base ? null : <JoinAtFrontDesk plans={plans} />}
        <PaymentHistory payments={payments} timeZone={timeZone} />
        <div data-rises className="flex flex-col gap-3 [--rise-from:4] empty:hidden">
          {base ? <ChangePlan plans={changePlanOptions(plans, current)} yourPlanId={base.plan.id} /> : null}
          <PastFreezes freezes={groups.past} timeZone={timeZone} now={now} />
          <PastMemberships memberships={past} startsOpen={current.length === 0} timeZone={timeZone} now={now} />
        </div>
      </div>
    </ActionResultsProvider>
  );
}

export async function MembershipView() {
  const { name } = await requirePageUser("/account/membership");
  const [view, trials, plans] = await Promise.all([getMyMemberships(), getMyTrialEligibility(), listJoinablePlans()]);
  return <MembershipContent view={view} memberName={name} trials={trials} plans={plans} now={new Date()} />;
}
