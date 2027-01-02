"use client";

import { useState, type FormEvent } from "react";
import type { z } from "zod";
import { focusesResults, useActionResults, type RowAction } from "@/components/action-results";
import { ChoiceField } from "@/components/choice-field";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DetailList } from "@/components/detail-list";
import { FootedForm } from "@/components/footed-form";
import { InputField } from "@/components/form-field";
import { FormPanel } from "@/components/form-panel";
import { SubmitButton } from "@/components/submit-button";
import { FreezeCategory } from "@/generated/prisma/enums";
import { pluralDays } from "@/lib/memberships-ui/display";
import { freezeRequestFormSchema, inviteFormSchema } from "@/lib/memberships-ui/forms";
import { freezePreview, type FreezePreview } from "@/lib/memberships-ui/freeze-preview";
import { FREEZE_CATEGORY_LABELS, FREEZE_INTRO, TRIAL_KIND_LABELS } from "@/lib/memberships-ui/labels";
import { useMembershipForm, type MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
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

  return { ...form, onSubmit: submitValid(form) };
}

/** A form's `onSubmit`: one request at a time, and only with fields the shared schema accepts. */
function submitValid({ pending, validate, submit }: ReturnType<typeof useMembershipForm>) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const element = event.currentTarget;
    if (!validate(element)) return;
    submit(element);
  };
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

const REASONS = Object.values(FreezeCategory).map((value) => ({ value, label: FREEZE_CATEGORY_LABELS[value] }));

/**
 * What the chosen dates come to, under the last day, and read out once whenever that changes, with the new end date the
 * box below shows. It keeps the room of its longest text, two lines in a narrow column, so the dialog never moves.
 */
export function FreezeDaysHint({ preview, maxDays, daysLeft }: { preview: FreezePreview; maxDays: number; daysLeft: number }) {
  return (
    <span className="@container block">
      <span role="status" className="relative block min-h-[2lh] @min-[17rem]:min-h-[1lh]">
        {preview.kind === "no_dates" ? `Up to ${maxDays} days, both days included.` : null}
        {preview.kind === "over_days_left" ? (
          <>
            <Strong>{`${pluralDays(preview.days)}.`}</Strong>
            {` You have ${daysLeft} freeze ${daysLeft === 1 ? "day" : "days"} left.`}
          </>
        ) : null}
        {preview.kind === "moves_end" ? (
          <>
            <Strong>{pluralDays(preview.days)}</Strong>
            {`, you have ${daysLeft} left`}
            <span className="sr-only">{`. Ends after the freeze: ${formatLocalDate(preview.newLastDay)}.`}</span>
          </>
        ) : null}
      </span>
    </span>
  );
}

/** The membership's last day now, and the one it would have after the freeze. */
export function FreezeEndDates({ membershipLastDay, preview }: { membershipLastDay: LocalDate; preview: FreezePreview }) {
  return (
    <DetailList
      look="box"
      items={[
        { term: "Ends now", value: formatLocalDate(membershipLastDay) },
        {
          term: "Ends after the freeze",
          value:
            preview.kind === "moves_end" ? (
              formatLocalDate(preview.newLastDay)
            ) : (
              <span className="font-normal text-muted-foreground">Choose your days</span>
            ),
        },
      ]}
    />
  );
}

/**
 * "Request a freeze" opening the request form in a dialog, which can't be closed while the request is being sent.
 * `primary` fills the button: the page's one filled action (`primaryMemberAction`).
 */
export function FreezeRequestButton({ primary, ...fields }: FreezeRequestFields & { primary: boolean }) {
  return (
    <FormPanel
      look="dialog"
      wide
      label="Request a freeze"
      variant={primary ? "default" : "outline"}
      title="Request a freeze"
      description={FREEZE_INTRO}
    >
      {(options) => <FreezeRequestForm {...fields} options={options} />}
    </FormPanel>
  );
}

export function FreezeRequestForm({
  membershipId,
  earliestStart,
  earliestLabel,
  membershipLastDay,
  maxDays,
  daysLeft,
  options,
}: FreezeRequestFields & { options?: MembershipFormOptions }) {
  const form = useMembershipForm(requestFreezeAction, freezeRequestFormSchema, options);
  const { formRef, state, pending, errors } = form;
  // The fields own their values; this is a copy for what is said about them.
  const [dates, setDates] = useState(NO_DATES);
  const preview = freezePreview({
    firstDay: chosenDay(dates.firstDay),
    lastDay: chosenDay(dates.lastDay),
    earliestStart: localDateSchema.parse(earliestStart),
    membershipLastDay,
    maxDays,
    daysLeft,
  });

  return (
    <FootedForm
      ref={formRef}
      noValidate
      onSubmit={submitValid(form)}
      onReset={() => setDates(NO_DATES)}
      error={state.status === "error" ? state.message : undefined}
      note={<p className="text-sm text-muted-foreground">The front desk approves it before it starts.</p>}
      button={
        <SubmitButton pending={pending} size="lg">
          {pending ? "Requesting…" : "Request freeze"}
        </SubmitButton>
      }
    >
      <input type="hidden" name="membershipId" value={membershipId} />
      <div className="grid gap-3 sm:grid-cols-2">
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
          hint={<FreezeDaysHint preview={preview} maxDays={maxDays} daysLeft={daysLeft} />}
          error={errors.lastDay}
          min={earliestStart}
          onChange={({ target }) => setDates((current) => ({ ...current, lastDay: target.value }))}
          required
        />
      </div>
      <FreezeEndDates membershipLastDay={membershipLastDay} preview={preview} />
      <ChoiceField
        id={`freeze-category-${membershipId}`}
        name="category"
        legend="Reason"
        choices={REASONS}
        error={errors.category}
        required
      />
    </FootedForm>
  );
}
