"use client";

import type { ComponentProps } from "react";
import { DetailList } from "@/components/detail-list";
import { FormPanel } from "@/components/form-panel";
import { Card, CardContent } from "@/components/ui/card";
import { firstName } from "@/lib/display-name";
import { formatPeriodEnd } from "@/lib/memberships-ui/display";
import type { MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
import { formatMoney } from "@/lib/money";
import type { ExtensionPreview } from "@/lib/services/memberships/queries";
import { ExtendForm } from "./extend-form";

/** Who pays, and whether our emails reach them, so a form promises a receipt only then. */
export type Payer = { name: string; getsEmail: boolean };

/** Said under a payment form's button. */
export function ReceiptNote({ payer }: { payer: Payer }) {
  if (!payer.getsEmail) return null;
  return <p className="text-sm wrap-anywhere text-muted-foreground">{firstName(payer.name)} gets a receipt by email.</p>;
}

type ExtendTarget = {
  membershipId: string;
  planName: string;
  payer: Payer;
  extension: ExtensionPreview;
  timeZone: string;
};

/** What the panel holds: the end now and after the payment, and the payment form. */
export function ExtendPanelBody({
  membershipId,
  payer,
  extension,
  timeZone,
  options,
}: Omit<ExtendTarget, "planName"> & { options?: MembershipFormOptions }) {
  const { currentEnd, newEnd, priceCents, currency } = extension;
  return (
    <ExtendForm
      membershipId={membershipId}
      currentEnd={currentEnd.toISOString()}
      priceCents={priceCents}
      currency={currency}
      options={options}
      receipt={<ReceiptNote payer={payer} />}
    >
      <Card size="sm">
        <CardContent>
          <DetailList
            look="rows"
            items={[
              { term: "Ends now", value: formatPeriodEnd(currentEnd, timeZone) },
              { term: "Will end", value: <span className="text-lg font-semibold">{formatPeriodEnd(newEnd, timeZone)}</span> },
            ]}
          />
        </CardContent>
      </Card>
    </ExtendForm>
  );
}

type ExtendButtonProps = ExtendTarget & Pick<ComponentProps<typeof FormPanel>, "variant" | "size" | "context">;

/** "Extend for $81": opens the payment form for one more billing period in a panel. Needs the page's `ActionResults`. */
export function ExtendButton({ variant, size = "lg", context, ...target }: ExtendButtonProps) {
  const { payer, planName, extension } = target;
  return (
    <FormPanel
      label={`Extend for ${formatMoney(extension.priceCents, extension.currency)}`}
      context={context}
      variant={variant}
      size={size}
      title="Extend"
      description={`${payer.name}, ${planName}`}
    >
      {(options) => <ExtendPanelBody {...target} options={options} />}
    </FormPanel>
  );
}
