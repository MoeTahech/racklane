import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { EmptyState } from "@/components/empty-state";
import { ADMIN_HOME } from "@/components/layout/nav";
import { PersonCell } from "@/components/person-cell";
import { requirePageUser } from "@/lib/auth/session";
import { listHref } from "@/lib/list-href";
import { loadOrNull } from "@/lib/load-or-null";
import { formatDay, formatPeriodEndDay, freezeButtonContext, freezeDaysText } from "@/lib/memberships-ui/display";
import { FREEZE_CATEGORY_LABELS } from "@/lib/memberships-ui/labels";
import { listPendingFreezes, TODAY_LIST_LIMIT, type PendingFreeze } from "@/lib/services/memberships/queries";
import { FreezeDecisionButtons } from "../memberships/row-actions";
import { PartUnavailable, TodayRows, TodaySection } from "./today-section";

export const FREEZES_TITLE = "Freeze requests";

function RequestPerson({ freeze, timeZone }: { freeze: PendingFreeze; timeZone: string }) {
  return (
    <PersonCell
      name={freeze.owner.name}
      href={`/admin/members/${freeze.owner.id}`}
      linkContext={`, ${freeze.planName}`}
      detail={
        <>
          <span className="block">
            {freezeDaysText(freeze, timeZone)}, {FREEZE_CATEGORY_LABELS[freeze.category].toLowerCase()}
          </span>
          <span className="block">
            {freeze.planName}, ends {formatPeriodEndDay(freeze.currentPeriodEnd, timeZone)}. Asked on {formatDay(freeze.requestedAt, timeZone)}
          </span>
        </>
      }
    />
  );
}

/**
 * The freeze requests waiting for a decision, soonest start first, with Approve and Reject. The admin decides them only
 * here and on a membership's own page, so `?freezes=all` shows the rest of a long queue.
 */
export async function FreezeRequests({ searchParams }: { searchParams: PageProps<"/admin/today">["searchParams"] }) {
  const showAll = (await searchParams).freezes === "all";
  const allHref = listHref(ADMIN_HOME, { freezes: "all" });
  const address = showAll ? allHref : ADMIN_HOME;
  await requirePageUser(address, "ADMIN");
  const queue = await loadOrNull("[today] freeze requests unavailable", () =>
    listPendingFreezes(showAll ? {} : { limit: TODAY_LIST_LIMIT }),
  );
  const more = queue && !showAll && queue.total > queue.freezes.length;

  return (
    <ActionResultsProvider address={address}>
      <TodaySection
        title={FREEZES_TITLE}
        count={queue?.total ? `${queue.total} waiting` : undefined}
        waiting
        more={more ? { href: allHref, label: `See all ${queue.total} freeze requests` } : null}
      >
        <ActionResults />
        {!queue ? (
          <PartUnavailable />
        ) : queue.freezes.length === 0 ? (
          <EmptyState title="No freeze requests" />
        ) : (
          <TodayRows
            label="Freeze requests"
            rows={queue.freezes}
            person={(freeze) => <RequestPerson freeze={freeze} timeZone={queue.timeZone} />}
            actions={(freeze) => (
              <FreezeDecisionButtons
                freezeId={freeze.id}
                context={freezeButtonContext(freeze, queue.timeZone)}
                description={`${freeze.owner.name} asked to freeze ${freeze.planName}: ${freezeDaysText(freeze, queue.timeZone)}. Reason: ${FREEZE_CATEGORY_LABELS[freeze.category]}. Rejecting leaves the membership as it is.`}
              />
            )}
          />
        )}
      </TodaySection>
    </ActionResultsProvider>
  );
}
