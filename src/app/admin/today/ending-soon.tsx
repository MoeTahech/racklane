import { ActionResults, ActionResultsProvider } from "@/components/action-results";
import { EmptyState } from "@/components/empty-state";
import { ADMIN_HOME } from "@/components/layout/nav";
import { EndsSoon } from "@/components/membership-end";
import { PersonCell } from "@/components/person-cell";
import { requirePageUser } from "@/lib/auth/session";
import { countText } from "@/lib/found-text";
import { listHref } from "@/lib/list-href";
import { loadOrNull } from "@/lib/load-or-null";
import { daysLeftText, endsSoonText } from "@/lib/memberships-ui/display";
import { listMembershipsToExtend } from "@/lib/services/memberships/queries";
import { ExtendButton } from "../memberships/extend-panel";
import { PartUnavailable, TodayRows, TodaySection } from "./today-section";

export const ENDING_TITLE = "Ending in the next 7 days";

/** Front-desk memberships to ask about: soonest end first, each with its Extend panel. */
export async function EndingSoon() {
  await requirePageUser(ADMIN_HOME, "ADMIN");
  const list = await loadOrNull("[today] memberships ending soon unavailable", listMembershipsToExtend);
  const more = list && list.total > list.memberships.length;

  return (
    <ActionResultsProvider>
      <TodaySection
        title={ENDING_TITLE}
        count={list?.total ? countText(list.total, "person", "people") : undefined}
        more={more ? { href: listHref("/admin/memberships", { status: "ending" }), label: "See everything that ends in 7 days" } : null}
      >
        <ActionResults />
        {!list ? (
          <PartUnavailable />
        ) : list.memberships.length === 0 ? (
          <EmptyState title="No memberships to extend" />
        ) : (
          <TodayRows
            label="Memberships ending in the next 7 days"
            rows={list.memberships}
            person={({ owner, planName, currentPeriodEnd }) => (
              <PersonCell
                name={owner.name}
                href={`/admin/members/${owner.id}`}
                detail={`${planName}, ${endsSoonText(currentPeriodEnd, list.timeZone, list.now)}`}
                phoneDetail={<EndsSoon>{daysLeftText(currentPeriodEnd, list.timeZone, list.now) ?? "Last day"}</EndsSoon>}
              />
            )}
            oneAction
            actions={({ id, planName, owner, extension }) => (
              <ExtendButton
                membershipId={id}
                planName={planName}
                payer={owner}
                extension={extension}
                timeZone={list.timeZone}
                variant="secondary"
                size="default"
                context={`, ${owner.name}, ${planName}`}
              />
            )}
          />
        )}
      </TodaySection>
    </ActionResultsProvider>
  );
}
