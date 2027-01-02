import { EmptyState } from "@/components/empty-state";
import { ADMIN_HOME } from "@/components/layout/nav";
import { PaymentsPanel } from "@/components/payments-panel";
import type { PaymentMethod } from "@/generated/prisma/client";
import { requirePageUser } from "@/lib/auth/session";
import { countText } from "@/lib/found-text";
import { listHref } from "@/lib/list-href";
import { loadOrNull } from "@/lib/load-or-null";
import { getTakenToday } from "@/lib/services/memberships/queries";
import { PartUnavailable, TodaySection } from "./today-section";

export const TAKEN_TITLE = "Taken today";

const paymentsHref = (method: PaymentMethod | null = null) => listHref("/admin/payments", { range: "today", method });

/** What today's payments kept, by method; each method leads to its payments of today. */
export async function TakenToday() {
  await requirePageUser(ADMIN_HOME, "ADMIN");
  const taken = await loadOrNull("[today] payments unavailable", getTakenToday);
  const seeAll = { href: paymentsHref(), label: "See all" };

  return (
    <TodaySection title={TAKEN_TITLE} count={taken?.count ? countText(taken.count, "payment", "payments") : undefined}>
      {!taken ? (
        <PartUnavailable />
      ) : taken.count === 0 ? (
        <EmptyState title="No payments yet" />
      ) : (
        <PaymentsPanel totals={taken.totals} hrefFor={paymentsHref} more={seeAll} />
      )}
    </TodaySection>
  );
}
