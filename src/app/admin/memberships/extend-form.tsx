"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { FootedForm } from "@/components/footed-form";
import { SubmitButton } from "@/components/submit-button";
import { paidText } from "@/lib/memberships-ui/display";
import { extendFormSchema } from "@/lib/memberships-ui/forms";
import { useMembershipForm, type MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
import type { ManualPaymentMethod } from "@/lib/services/memberships/schemas";
import { extendMembershipAction } from "./actions";
import { PaymentFields } from "./payment-fields";

type ExtendFormProps = {
  membershipId: string;
  currentEnd: string;
  priceCents: number;
  currency: string;
  options?: MembershipFormOptions;
  /** Said under the button. */
  receipt?: ReactNode;
  /** What stands above the payment fields. */
  children?: ReactNode;
};

/**
 * Records the payment that extends a running front-desk membership by one billing period.
 * `currentEnd` (ISO) is the period end the page shows. Every refresh passes the new one, so the
 * next submit carries it while the typed fields stay.
 */
export function ExtendForm({ membershipId, currentEnd, priceCents, currency, options, receipt, children }: ExtendFormProps) {
  const [method, setMethod] = useState<ManualPaymentMethod | null>(null);
  const { formRef, state, pending, errors, validate, submit } = useMembershipForm(extendMembershipAction, extendFormSchema, options);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    if (!validate(form)) return;
    submit(form, (event.nativeEvent as SubmitEvent).submitter);
  }

  return (
    <FootedForm
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      onReset={() => setMethod(null)}
      error={state.status === "error" ? state.message : undefined}
      note={receipt}
      button={
        <SubmitButton pending={pending} size="lg">
          {pending ? "Recording…" : `Record ${paidText(priceCents, currency, method)}`}
        </SubmitButton>
      }
    >
      <input type="hidden" name="membershipId" value={membershipId} />
      <input type="hidden" name="shownEnd" value={currentEnd} />
      {children}
      <PaymentFields idPrefix={`extend-${membershipId}`} errors={errors} onMethodChange={setMethod} />
    </FootedForm>
  );
}
