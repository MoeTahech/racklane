import { db } from "@/lib/db";
import { extendManualMembership, type ExtendManualMembershipInput } from "@/lib/services/memberships/manual";

/**
 * Extends a membership like an admin on a freshly loaded page: `shownEnd` is the stored period end,
 * unless the test passes the end an older page showed.
 */
export async function extendFromCurrentEnd({
  shownEnd,
  ...input
}: Omit<ExtendManualMembershipInput, "shownEnd"> & { shownEnd?: Date }) {
  if (shownEnd) return extendManualMembership({ ...input, shownEnd });
  const { currentPeriodEnd } = await db.membership.findUniqueOrThrow({
    where: { id: input.membershipId },
    select: { currentPeriodEnd: true },
  });
  return extendManualMembership({ ...input, shownEnd: currentPeriodEnd });
}
