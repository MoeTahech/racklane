import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ADMIN_HOME } from "@/components/layout/nav";
import { PersonCell } from "@/components/person-cell";
import { buttonVariants } from "@/components/ui/button";
import { requirePageUser } from "@/lib/auth/session";
import { countText } from "@/lib/found-text";
import { listHref } from "@/lib/list-href";
import { loadOrNull } from "@/lib/load-or-null";
import { nearDayText } from "@/lib/memberships-ui/display";
import { listNewWithoutMembership } from "@/lib/services/memberships/queries";
import { localDateOf } from "@/lib/time";
import { PartUnavailable, TodayRows, TodaySection } from "./today-section";

export const NEW_MEMBERS_TITLE = "New, without a membership";

/** People who signed up lately and have nothing yet: newest first, each with the way to their page. */
export async function NewMembers() {
  await requirePageUser(ADMIN_HOME, "ADMIN");
  const list = await loadOrNull("[today] new members unavailable", listNewWithoutMembership);
  const more = list && list.total > list.members.length;

  return (
    <TodaySection
      title={NEW_MEMBERS_TITLE}
      count={list?.total ? countText(list.total, "person", "people") : undefined}
      more={more ? { href: listHref("/admin/members", { status: "none" }), label: "See everyone without a membership" } : null}
    >
      {!list ? (
        <PartUnavailable />
      ) : list.members.length === 0 ? (
        <EmptyState title="Nobody new in the last 14 days" />
      ) : (
        <TodayRows
          label="New members without a membership"
          rows={list.members}
          person={({ id, name, createdAt }) => (
            <PersonCell
              name={name}
              href={`/admin/members/${id}`}
              detail={`Joined ${nearDayText(localDateOf(createdAt, list.timeZone), localDateOf(list.now, list.timeZone))}`}
            />
          )}
          actions={({ id, name }) => (
            <Link href={`/admin/members/${id}`} className={buttonVariants({ variant: "secondary" })}>
              {/* One child of the button, which would drop the spaces between several. */}
              <span>
                Start<span className="@max-2xl/data-table:sr-only"> a membership</span>
                <span className="sr-only"> for {name}</span>
              </span>
            </Link>
          )}
          oneAction
        />
      )}
    </TodaySection>
  );
}
