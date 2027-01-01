"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { z } from "zod";
import { focusesResults, useActionResults, type RowAction } from "@/components/action-results";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Disclosure } from "@/components/disclosure";
import { InputField, SelectField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { FreezeCategory } from "@/generated/prisma/enums";
import { pluralDays } from "@/lib/memberships-ui/display";
import { freezeRequestFormSchema, inviteFormSchema } from "@/lib/memberships-ui/forms";
import { dayAfterAnother, freezePreview, type FreezePreviewInput } from "@/lib/memberships-ui/freeze-preview";
import { FREEZE_CATEGORY_LABELS, TRIAL_KIND_LABELS } from "@/lib/memberships-ui/labels";
import { useMembershipForm } from "@/lib/memberships-ui/use-membership-form";
import { localDateSchema } from "@/lib/services/memberships/schemas";
import { formatLocalDate, type LocalDate } from "@/lib/time";
import {
  cancelFreezeAction,
  createInviteAction,
  leaveMembershipAction,
  removePartnerAction,
  requestFreezeAction,
  resendInviteAction,
  revokeInviteAction,
  startTrialAction,
} from "./actions";

type Run = ReturnType<typeof useActionResults>["run"];

function submitTo(run: Run, key: string, pendingMessage: string, action: RowAction) {
  return (formData: FormData) => run({ key, pendingMessage, action, formData });
}

/**
 * A member form with fields: its own values, errors, pending state and focus
 * (`useMembershipForm`), and its message in the page's results region, which survives the refresh
 * that removes the form (a sent invite replaces the invite form). Unless the outcome has field
 * errors, focus moves to that message (`focusesResults`), since the refresh may have removed the form
 * and its focused submit button, also after an error such as an invite created but not emailed.
 */
function useMemberForm<S extends z.ZodType>(action: RowAction, schema: S, key: string, pendingMessage: string) {
  const { announce, report } = useActionResults();
  const form = useMembershipForm(action, schema, {
    onStart: () => announce({ key, message: pendingMessage }),
    onSettled: (outcome) => report(outcome, { focus: focusesResults(outcome) }),
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.pending) return;
    const element = event.currentTarget;
    if (!form.validate(element)) return;
    form.submit(element);
  }

  return { ...form, onSubmit };
}

// ─── Trials ──────────────────────────────────────────────────────────────────

/** `primary` fills the trigger: the page's one filled action (`primaryMemberAction`). */
export function StartTrialButton({
  kind,
  title,
  description,
  primary,
}: {
  kind: "GYM" | "CLASS";
  title: string;
  description: string;
  primary: boolean;
}) {
  const { run, pendingKey, resultsRef } = useActionResults();
  const key = `trial:${kind}`;
  return (
    <ConfirmDialog
      triggerLabel="Start"
      triggerContext={` ${TRIAL_KIND_LABELS[kind]}`}
      pendingLabel="Starting…"
      triggerVariant={primary ? "default" : "secondary"}
      title={title}
      description={description}
      confirmLabel="Start trial"
      cancelLabel="Not now"
      action={submitTo(run, key, "Starting your trial…", startTrialAction)}
      pending={pendingKey === key}
      finalFocus={resultsRef}
    >
      <input type="hidden" name="kind" value={kind} />
    </ConfirmDialog>
  );
}

// ─── Couples: partner and invites ────────────────────────────────────────────

export function RemovePartnerButton({ seatId, name }: { seatId: string; name: string }) {
  const { run, pendingKey, resultsRef } = useActionResults();
  const key = `remove:${seatId}`;
  return (
    <ConfirmDialog
      triggerLabel="Remove"
      pendingLabel="Removing…"
      triggerSize="sm"
      title={`Remove ${name}?`}
      description={`${name} loses access right away. You can invite someone else.`}
      confirmLabel="Remove partner"
      tone="destructive"
      action={submitTo(run, key, "Removing your partner…", removePartnerAction)}
      pending={pendingKey === key}
      finalFocus={resultsRef}
    >
      <input type="hidden" name="seatId" value={seatId} />
    </ConfirmDialog>
  );
}

export function LeaveMembershipButton({ membershipId, planName, ownerName }: { membershipId: string; planName: string; ownerName: string }) {
  const { run, pendingKey, resultsRef } = useActionResults();
  const key = `leave:${membershipId}`;
  return (
    <ConfirmDialog
      triggerLabel="Leave membership"
      pendingLabel="Leaving…"
      title={`Leave ${planName}?`}
      description={`You lose access to ${planName} right away. ${ownerName} would have to invite you again.`}
      confirmLabel="Leave membership"
      tone="destructive"
      action={submitTo(run, key, "Leaving the membership…", leaveMembershipAction)}
      pending={pendingKey === key}
      finalFocus={resultsRef}
    >
      <input type="hidden" name="membershipId" value={membershipId} />
    </ConfirmDialog>
  );
}

export function InviteRowActions({ inviteId, email }: { inviteId: string; email: string }) {
  const { run, pendingKey, resultsRef } = useActionResults();
  const resendKey = `resend:${inviteId}`;
  const revokeKey = `revoke:${inviteId}`;
  const resending = pendingKey === resendKey;
  return (
    <div className="flex flex-wrap gap-2">
      <form action={submitTo(run, resendKey, "Sending the invite again…", resendInviteAction)}>
        <input type="hidden" name="inviteId" value={inviteId} />
        <SubmitButton pending={resending} variant="outline" size="sm">
          {resending ? "Sending…" : "Resend"}
        </SubmitButton>
      </form>
      <ConfirmDialog
        triggerLabel="Withdraw"
        pendingLabel="Withdrawing…"
        triggerSize="sm"
        title="Withdraw this invite?"
        description={`The link sent to ${email} will stop working. You can send a new invite later.`}
        confirmLabel="Withdraw invite"
        tone="destructive"
        action={submitTo(run, revokeKey, "Withdrawing the invite…", revokeInviteAction)}
        pending={pendingKey === revokeKey}
        finalFocus={resultsRef}
      >
        <input type="hidden" name="inviteId" value={inviteId} />
      </ConfirmDialog>
    </div>
  );
}

/** `primary` fills the submit button: the page's one filled action (`primaryMemberAction`). */
export function InviteForm({ membershipId, primary }: { membershipId: string; primary: boolean }) {
  const { formRef, pending, errors, onSubmit } = useMemberForm(
    createInviteAction,
    inviteFormSchema,
    `invite:${membershipId}`,
    "Sending the invite…",
  );

  return (
    <form ref={formRef} method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="membershipId" value={membershipId} />
      <InputField
        id={`invite-email-${membershipId}`}
        name="email"
        type="email"
        label="Partner's email"
        hint="We'll email them a link to join this membership."
        error={errors.email}
        autoComplete="off"
        maxLength={254}
        required
      />
      <SubmitButton pending={pending} variant={primary ? "default" : "outline"} className="self-start">
        {pending ? "Sending…" : "Send invite"}
      </SubmitButton>
    </form>
  );
}

// ─── Freezes ─────────────────────────────────────────────────────────────────

export function CancelFreezeButton({ freezeId, approved, daysText }: { freezeId: string; approved: boolean; daysText: string }) {
  const { run, pendingKey, resultsRef } = useActionResults();
  const key = `cancel-freeze:${freezeId}`;
  return (
    <ConfirmDialog
      triggerLabel={approved ? "Cancel freeze" : "Cancel request"}
      pendingLabel="Cancelling…"
      triggerSize="sm"
      title={approved ? "Cancel this freeze?" : "Withdraw this freeze request?"}
      description={
        approved
          ? `The freeze won't happen, and your end date moves back by ${daysText}.`
          : "The gym won't see this request. You can ask for other dates."
      }
      confirmLabel={approved ? "Cancel freeze" : "Withdraw request"}
      cancelLabel="Keep it"
      tone="destructive"
      action={submitTo(run, key, "Cancelling the freeze…", cancelFreezeAction)}
      pending={pendingKey === key}
      finalFocus={resultsRef}
    >
      <input type="hidden" name="freezeId" value={freezeId} />
    </ConfirmDialog>
  );
}

type FreezeRequestFields = {
  membershipId: string;
  /** A local date (YYYY-MM-DD). */
  earliestStart: string;
  /** `earliestStart` for reading. */
  earliestLabel: string;
  /** The last day the membership covers now. */
  membershipLastDay: LocalDate;
  maxDays: number;
  daysLeft: number;
};

const NO_DATES = { firstDay: "", lastDay: "" };

/** A date field's value; null while it is empty or not a date. */
function chosenDay(value: string): LocalDate | null {
  return localDateSchema.safeParse(value).data ?? null;
}

function Strong({ children }: { children: string }) {
  return <span className="font-semibold text-foreground">{children}</span>;
}

/** What the chosen dates do. It keeps the room of its longest text, two lines or three in a narrow panel, so the form never moves. */
export function FreezePreviewLine({ id, ...input }: FreezePreviewInput & { id: string }) {
  const { membershipLastDay, maxDays, daysLeft } = input;
  const preview = freezePreview(input);
  return (
    <p id={id} role="status" className="min-h-[3lh] text-sm text-muted-foreground @min-[22rem]/side-panel:min-h-[2lh]">
      {preview.kind === "no_dates" ? `Up to ${maxDays} days, both days included.` : <Strong>{`${pluralDays(preview.days)}.`}</Strong>}
      {preview.kind === "over_days_left" ? ` You have ${daysLeft} freeze ${daysLeft === 1 ? "day" : "days"} left.` : null}
      {preview.kind === "moves_end" ? (
        <>
          {" "}
          If the gym approves, your membership ends <Strong>{formatLocalDate(preview.newLastDay)}</Strong>, not{" "}
          {dayAfterAnother(membershipLastDay, preview.newLastDay)}.
        </>
      ) : null}
    </p>
  );
}

/**
 * "Request a freeze" opening the request form in its place. While open the form's submit carries the
 * fill (when this is the page's primary action), and the form's own Cancel sits beside it. While a
 * request is being sent the panel can't be closed: closing would not stop the request, so it would
 * look dropped and still be created.
 */
export function FreezeRequestDisclosure({ primary, ...fields }: FreezeRequestFields & { primary: boolean }) {
  return (
    <Disclosure label="Request a freeze" variant={primary ? "default" : "outline"}>
      {({ close, setBusy }) => <FreezeRequestForm {...fields} primary={primary} onCancel={close} onPendingChange={setBusy} />}
    </Disclosure>
  );
}

export function FreezeRequestForm({
  membershipId,
  earliestStart,
  earliestLabel,
  membershipLastDay,
  maxDays,
  daysLeft,
  primary,
  onCancel,
  onPendingChange,
}: FreezeRequestFields & { primary: boolean; onCancel: () => void; onPendingChange?: (pending: boolean) => void }) {
  const { formRef, pending, errors, onSubmit } = useMemberForm(
    requestFreezeAction,
    freezeRequestFormSchema,
    `freeze-request:${membershipId}`,
    "Requesting the freeze…",
  );
  // The fields own their values; this is a copy for the line below them.
  const [dates, setDates] = useState(NO_DATES);
  const previewId = `freeze-preview-${membershipId}`;

  useEffect(() => {
    if (!onPendingChange) return;
    onPendingChange(pending);
    return () => onPendingChange(false);
  }, [pending, onPendingChange]);

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      onReset={() => setDates(NO_DATES)}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="membershipId" value={membershipId} />
      {/* A mouse's small text (from `md` up) needs less room than a finger's: a full date fits from 362 px. */}
      <div className="grid gap-3 @md/side-panel:grid-cols-2 md:pointer-fine:@min-[22.75rem]/side-panel:grid-cols-2">
        <InputField
          id={`freeze-first-${membershipId}`}
          name="firstDay"
          type="date"
          label="First day"
          hint={`Earliest: ${earliestLabel}`}
          error={errors.firstDay}
          min={earliestStart}
          onChange={({ target }) => setDates((current) => ({ ...current, firstDay: target.value }))}
          required
        />
        <InputField
          id={`freeze-last-${membershipId}`}
          name="lastDay"
          type="date"
          label="Last day"
          describedBy={previewId}
          error={errors.lastDay}
          min={earliestStart}
          onChange={({ target }) => setDates((current) => ({ ...current, lastDay: target.value }))}
          required
        />
      </div>
      <FreezePreviewLine
        id={previewId}
        firstDay={chosenDay(dates.firstDay)}
        lastDay={chosenDay(dates.lastDay)}
        earliestStart={localDateSchema.parse(earliestStart)}
        membershipLastDay={membershipLastDay}
        maxDays={maxDays}
        daysLeft={daysLeft}
      />
      <SelectField
        id={`freeze-category-${membershipId}`}
        name="category"
        label="Reason"
        defaultValue=""
        error={errors.category}
        required
        className="w-full @md/side-panel:w-64"
      >
        <NativeSelectOption value="" disabled>
          Choose a reason
        </NativeSelectOption>
        {Object.values(FreezeCategory).map((category) => (
          <NativeSelectOption key={category} value={category}>
            {FREEZE_CATEGORY_LABELS[category]}
          </NativeSelectOption>
        ))}
      </SelectField>
      <p className="text-sm text-muted-foreground">The gym approves a freeze before it starts.</p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={pending} variant={primary ? "default" : "outline"}>
          {pending ? "Requesting…" : "Request freeze"}
        </SubmitButton>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
