import { connection } from "next/server";
import { Suspense } from "react";
import { StatValue } from "@/components/stat-value";
import { buildPlanView, START_CHOICE } from "@/lib/memberships-ui/plan-builder";
import { formatDollars } from "@/lib/money";
import { loadPublicOffer } from "@/lib/services/memberships/public-offer";
import { StorySteps } from "./story-steps";

/** What the plan on the example receipt costs, so it never differs from the plan builder's price. */
export async function ReceiptAmount() {
  await connection();
  const offer = await loadPublicOffer();
  const view = buildPlanView(offer?.plans ?? [], START_CHOICE);
  if (!view) return null;
  // Without the wanted plan the view shows another one, whose price isn't this receipt's.
  const { people, classAccess, months } = view.choice;
  if (people !== START_CHOICE.people || classAccess !== START_CHOICE.classAccess || months !== START_CHOICE.months) {
    return null;
  }
  return (
    <StatValue size="receipt" tone="inherit">
      {formatDollars(view.totalCents)}
    </StatValue>
  );
}

/** What a membership does, in four steps. Only the receipt's amount waits for the visit. */
export function MembershipStory() {
  return (
    <StorySteps
      receiptAmount={
        <Suspense fallback={null}>
          <ReceiptAmount />
        </Suspense>
      }
    />
  );
}
