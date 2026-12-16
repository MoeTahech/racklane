import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPeriodEnd } from "@/lib/memberships-ui/display";
import { formatMoney } from "@/lib/money";
import type { ExtensionPreview } from "@/lib/services/memberships/queries";
import { ExtendForm } from "./extend-form";

/** "Extend to {new end} for {price}", with the payment form. */
export function ExtendCard({
  membershipId,
  planName,
  extension,
  timeZone,
  headingLevel = 3,
}: {
  membershipId: string;
  planName: string;
  extension: ExtensionPreview;
  timeZone: string;
  /** The title's heading level: 2 where the card follows the page title, 3 under an "Extend" section heading. */
  headingLevel?: 2 | 3;
}) {
  const newEnd = formatPeriodEnd(extension.newEnd, timeZone);
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={headingLevel} className="wrap-anywhere">
          Extend {planName}
        </CardTitle>
        <CardDescription>
          Extend to {newEnd} for {formatMoney(extension.priceCents, extension.currency)}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ExtendForm membershipId={membershipId} />
      </CardContent>
    </Card>
  );
}
