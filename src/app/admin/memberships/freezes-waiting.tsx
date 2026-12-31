import { ADMIN_HOME } from "@/components/layout/nav";
import { TextLink } from "@/components/text-link";
import { requirePageUser } from "@/lib/auth/session";
import { loadOrNull } from "@/lib/load-or-null";
import { freezeRequestsWaitingText } from "@/lib/memberships-ui/display";
import { countPendingFreezes } from "@/lib/services/memberships/queries";

/** One line that leads to the freeze requests on Today, only while some wait. */
export async function FreezesWaiting() {
  await requirePageUser("/admin/memberships", "ADMIN");
  const count = await loadOrNull("[memberships] pending freeze count unavailable", countPendingFreezes);
  if (!count) return null;
  return (
    <p className="mb-3.5">
      {freezeRequestsWaitingText(count)}. <TextLink href={ADMIN_HOME}>Decide on Today</TextLink>
    </p>
  );
}
