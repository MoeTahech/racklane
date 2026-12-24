import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache, Suspense } from "react";
import { CountBadge } from "@/components/count-badge";
import { isAuthError } from "@/lib/auth/guards";
import { freezeRequestsWaitingText } from "@/lib/memberships-ui/display";
import { countPendingFreezes } from "@/lib/services/memberships/queries";
import { ADMIN_MEMBERSHIPS_HREF, type NavBadges } from "./nav";

/** One query per request: the sidebar and the phone menu both show the count. */
const pendingFreezeCount = cache(countPendingFreezes);

/**
 * The waiting freeze requests as a badge, or nothing: at 0, for a user who is no longer an admin
 * (the query checks the role first), and when the query fails, so the menu works without it.
 */
export async function PendingFreezeCount() {
  let count: number;
  try {
    count = await pendingFreezeCount();
  } catch (error) {
    unstable_rethrow(error);
    if (!isAuthError(error)) {
      console.error("[nav] pending freeze count unavailable", { name: error instanceof Error ? error.name : typeof error });
    }
    return null;
  }
  return <CountBadge count={count} description={freezeRequestsWaitingText(count)} className="ms-auto" />;
}

/**
 * The admin menu's badges. Render only for admins: the sidebar after the admin area's role check,
 * the phone menu when the header's user is an admin. Each count loads behind its own `<Suspense>`,
 * so the links show without it.
 */
export function adminNavBadges(): NavBadges {
  return {
    [ADMIN_MEMBERSHIPS_HREF]: (
      <Suspense fallback={null}>
        <PendingFreezeCount />
      </Suspense>
    ),
  };
}
