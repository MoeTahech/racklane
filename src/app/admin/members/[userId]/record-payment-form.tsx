"use client";

import { useId, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormAlert } from "@/components/form-alert";
import { SelectField } from "@/components/form-field";
import { FormPanel } from "@/components/form-panel";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { paidText, type RecordPaymentNotice } from "@/lib/memberships-ui/display";
import { recordPaymentFormSchema } from "@/lib/memberships-ui/forms";
import { useMembershipForm, type MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
import type { ManualPaymentMethod } from "@/lib/services/memberships/schemas";
import { ReceiptNote, type Payer } from "../../memberships/extend-panel";
import { PaymentFields } from "../../memberships/payment-fields";
import { recordPaymentAction } from "./actions";
import { CONFIRM_SWITCH, isSwitchConfirmation, recordPaymentStep } from "./record-payment-submit";

export type RecordPaymentPlanOption = {
  id: string;
  /** "Basic · $30/month" */
  label: string;
  priceCents: number;
  currency: string;
  notice: RecordPaymentNotice | null;
};

type RecordPaymentFormProps = { userId: string; plans: readonly RecordPaymentPlanOption[]; options?: MembershipFormOptions };

/**
 * Records a front-desk payment for a plan. The selected plan's notice says what recording it does
 * to the member's open base; a switch submits only through its confirm dialog, whose confirm button
 * adds `confirmSwitch` (the form never holds it), and a blocked plan can't be submitted.
 */
export function RecordPaymentForm({ userId, plans, options }: RecordPaymentFormProps) {
  const formId = useId();
  const resultRef = useRef<HTMLDivElement>(null);
  const [planId, setPlanId] = useState("");
  const [method, setMethod] = useState<ManualPaymentMethod | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { formRef, state, pending, errors, validate, submit } = useMembershipForm(recordPaymentAction, recordPaymentFormSchema, options);

  const plan = plans.find((candidate) => candidate.id === planId);
  const notice = plan?.notice ?? null;
  const submitLabel = plan ? `Record ${paidText(plan.priceCents, plan.currency, method)}` : "Record payment";

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const { submitter } = event.nativeEvent as SubmitEvent;
    const confirmed = isSwitchConfirmation(submitter instanceof HTMLButtonElement ? submitter : null);

    const step = recordPaymentStep({ notice, confirmed });
    if (step === "blocked" || !validate(form)) return;
    if (step === "confirm") {
      setConfirmOpen(true);
      return;
    }
    submit(form, submitter);
  }

  function onReset() {
    setPlanId("");
    setMethod(null);
  }

  return (
    <form id={formId} ref={formRef} method="post" noValidate onSubmit={onSubmit} onReset={onReset} className="flex flex-col gap-5">
      <input type="hidden" name="userId" value={userId} />
      <SelectField
        id={`${formId}-plan`}
        name="planId"
        label="Plan"
        defaultValue=""
        onChange={(event) => setPlanId(event.target.value)}
        error={errors.planId}
        required
        className="w-full"
      >
        <NativeSelectOption value="" disabled>
          Choose a plan
        </NativeSelectOption>
        {plans.map(({ id, label }) => (
          <NativeSelectOption key={id} value={id}>
            {label}
          </NativeSelectOption>
        ))}
      </SelectField>
      <FormAlert tone={notice?.tone ?? "info"}>{notice?.text}</FormAlert>
      <PaymentFields idPrefix={formId} errors={errors} onMethodChange={setMethod} />
      <div ref={resultRef} tabIndex={-1} className="outline-none">
        <FormAlert tone="error">{state.status === "error" ? state.message : undefined}</FormAlert>
      </div>
      {notice?.needsConfirm ? (
        <ConfirmDialog
          triggerLabel={submitLabel}
          pendingLabel="Recording…"
          triggerVariant="default"
          triggerSize="lg"
          title={notice.confirmTitle ?? "Switch membership?"}
          description={notice.confirmText}
          confirmLabel="Switch and record"
          tone="destructive"
          form={formId}
          validate={validate}
          submitValue={CONFIRM_SWITCH}
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          pending={pending}
          finalFocus={resultRef}
        />
      ) : (
        <SubmitButton pending={pending} disabled={notice?.blocked} size="lg">
          {pending ? "Recording…" : submitLabel}
        </SubmitButton>
      )}
    </form>
  );
}

type RecordPaymentButtonProps = Omit<RecordPaymentFormProps, "options"> &
  Pick<ComponentProps<typeof FormPanel>, "label" | "description" | "variant"> & { payer: Payer };

/** Opens the record-payment form in a panel. Needs the page's `ActionResults`. */
export function RecordPaymentButton({ userId, plans, payer, label, ...panel }: RecordPaymentButtonProps) {
  return (
    <FormPanel {...panel} label={label} title={label} size="lg">
      {(options) =>
        plans.length === 0 ? (
          <p className="text-muted-foreground">No plans are on offer right now.</p>
        ) : (
          <>
            <RecordPaymentForm userId={userId} plans={plans} options={options} />
            <ReceiptNote payer={payer} />
          </>
        )
      }
    </FormPanel>
  );
}
