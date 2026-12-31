import "server-only";
import { cache, Suspense } from "react";
import { CountBadge } from "@/components/count-badge";
import { loadOrNull } from "@/lib/load-or-null";
import { freezeRequestsWaitingText } from "@/lib/memberships-ui/display";
import { countPendingFreezes } from "@/lib/services/memberships/queries";
import { ADMIN_HOME, type NavBadges } from "./nav";

/** One query per request: the sidebar and the phone menu both show the count. */
const pendingFreezeCount = cache(countPendingFreezes);

/**
 * The waiting freeze requests as a badge, or nothing: at 0, for a user who no longer has admin access
 * (the query checks that first), and when the query fails, so the menu works without it.
 */
export async function PendingFreezeCount() {
  const count = await loadOrNull("[nav] pending freeze count unavailable", pendingFreezeCount);
  if (count === null) return null;
  return <CountBadge count={count} description={freezeRequestsWaitingText(count)} className="ms-auto" />;
}

/**
 * The admin menu's badges: the freeze requests on Today, where they are decided. Render only with
 * admin access: the sidebar after the admin area's check, the phone menu when the header's user has
 * it. Each count loads behind its own `<Suspense>`, so the links show without it.
 */
export function adminNavBadges(): NavBadges {
  return {
    [ADMIN_HOME]: (
      <Suspense fallback={null}>
        <PendingFreezeCount />
      </Suspense>
    ),
  };
}
