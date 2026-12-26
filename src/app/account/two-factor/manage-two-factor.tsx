"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CenteredCard } from "@/components/centered-card";
import { AppCodeField, RecoveryCodeField } from "@/components/code-fields";
import { ConfirmDialog, isImplicitSubmit } from "@/components/confirm-dialog";
import { FormAlert } from "@/components/form-alert";
import { InputField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { CHANGE_UNKNOWN_MESSAGE, NEW_CODES_UNKNOWN_MESSAGE, type TwoFactorChangeFailure } from "@/lib/auth/client-errors";
import { hardNavigate } from "@/lib/auth/navigation";
import { fieldErrors, twoFactorProofSchemas, type CodeMethod } from "@/lib/auth/schemas";
import { showFieldErrors } from "@/lib/forms/field-errors";
import { changeAppAction, newRecoveryCodesAction, turnOffAction, type ChangeAppResult } from "./actions";

type Change = "new-codes" | "change-app" | "turn-off";

export type AppChange = Exclude<ChangeAppResult, TwoFactorChangeFailure>;

/**
 * What someone with two-factor on can do. `onRecoveryCodes` and `onAppChange` hand the new codes or
 * the new key to the parent, which shows them; nothing here refreshes the page.
 */
export function ManageTwoFactor({
  isAdmin,
  returned,
  onRecoveryCodes,
  onAppChange,
  onReload,
}: {
  isAdmin: boolean;
  /** Back from another step, so focus moves to the heading. */
  returned: boolean;
  onRecoveryCodes: (codes: string[]) => void;
  onAppChange: (result: AppChange) => void;
  onReload: () => void;
}) {
  const [change, setChange] = useState<Change | null>(null);
  const [cancelled, setCancelled] = useState(false);

  function cancel() {
    setCancelled(true);
    setChange(null);
  }

  if (change === "new-codes") {
    return <NewCodesForm onRecoveryCodes={onRecoveryCodes} onCancel={cancel} onReload={onReload} />;
  }
  if (change === "change-app") {
    return (
      <ChangeForm
        title="Change authenticator app"
        description="Use this for a new phone or a different app, and have it ready. When you continue, your old app and recovery codes stop working, and two-factor sign-in is off until you connect the new one."
        submitLabel="Continue"
        pendingLabel="Checking…"
        action={changeAppAction}
        onDone={onAppChange}
        onCancel={cancel}
        onReload={onReload}
      />
    );
  }
  if (change === "turn-off") {
    return <TurnOffForm isAdmin={isAdmin} onCancel={cancel} onReload={onReload} />;
  }
  return (
    <CenteredCard
      title="Two-factor sign-in is on"
      description="When you sign in, you enter a code from your authenticator app after your password."
      focusTitle={returned || cancelled}
    >
      <div className="flex flex-col gap-3">
        <Button type="button" variant="outline" size="lg" onClick={() => setChange("new-codes")}>
          Get new recovery codes
        </Button>
        {isAdmin ? (
          <Button type="button" variant="outline" size="lg" onClick={() => setChange("change-app")}>
            Change authenticator app
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="lg" onClick={() => setChange("turn-off")}>
          Turn off
        </Button>
        <Link href="/account" className={buttonVariants({ variant: "link", className: "mt-2 self-center" })}>
          Back to your account
        </Link>
      </div>
    </CenteredCard>
  );
}

export function NewCodesForm({
  onRecoveryCodes,
  onCancel,
  onReload,
}: {
  onRecoveryCodes: (codes: string[]) => void;
  onCancel: () => void;
  onReload: () => void;
}) {
  return (
    <ChangeForm
      title="Get new recovery codes"
      description="You get 10 new codes, and your old ones stop working right away. Enter your password and a code to continue."
      submitLabel="Get new codes"
      pendingLabel="Checking…"
      unknownMessage={NEW_CODES_UNKNOWN_MESSAGE}
      action={newRecoveryCodesAction}
      onDone={(result) => onRecoveryCodes(result.recoveryCodes)}
      onCancel={onCancel}
      onReload={onReload}
    />
  );
}

const ADMIN_PAGES_CLOSE = "The admin pages close until you set up two-factor sign-in again.";

/** Says what turning it off costs: an admin also loses the admin pages. */
export function turnOffCopy(isAdmin: boolean) {
  const closing = isAdmin ? ` ${ADMIN_PAGES_CLOSE}` : "";
  return {
    description: `Enter your password and a code to turn it off.${closing}`,
    confirm: {
      title: "Turn off two-factor sign-in?",
      description: `Signing in will take only your password. Your authenticator app and recovery codes will stop working.${closing}`,
    },
  };
}

export function TurnOffForm({ isAdmin, onCancel, onReload }: { isAdmin: boolean; onCancel: () => void; onReload: () => void }) {
  return (
    <ChangeForm
      title="Turn off two-factor sign-in"
      {...turnOffCopy(isAdmin)}
      submitLabel="Turn off"
      pendingLabel="Turning off…"
      action={turnOffAction}
      // The header keeps the old user in the browser cache, so the next page must be a full load.
      onDone={() => hardNavigate("/account")}
      onCancel={onCancel}
      onReload={onReload}
    />
  );
}

function isFailure(result: { status: string }): result is TwoFactorChangeFailure {
  return result.status === "error" || result.status === "reload";
}

/**
 * The password and a code for one change. With `confirm`, a dialog asks once more before it is sent.
 * `unknownMessage` shows when the connection drops before the answer.
 */
export function ChangeForm<T extends { status: string }>({
  title,
  description,
  submitLabel,
  pendingLabel,
  unknownMessage = CHANGE_UNKNOWN_MESSAGE,
  confirm,
  action,
  onDone,
  onCancel,
  onReload,
}: {
  title: string;
  description: string;
  submitLabel: string;
  pendingLabel: string;
  unknownMessage?: string;
  confirm?: { title: string; description: string };
  action: (formData: FormData) => Promise<T>;
  onDone: (result: Exclude<T, TwoFactorChangeFailure>) => void;
  onCancel: () => void;
  onReload: () => void;
}) {
  const formId = useId();
  const [method, setMethod] = useState<CodeMethod>("app");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // State updates too late to stop a second submit, which would spend another try or recovery code.
  const inFlight = useRef(false);

  function validate(form: HTMLFormElement): boolean {
    setFormError(null);
    const parsed = twoFactorProofSchemas[method].safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      showFieldErrors(form, fieldErrors(parsed.error), setErrors);
      return false;
    }
    setErrors({});
    return true;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    if (!validate(form)) return;
    inFlight.current = true;
    setPending(true);
    const formData = new FormData(form);
    formData.set("method", method);
    const result = await action(formData).catch(() => ({ status: "error", message: unknownMessage }) as const);
    if (!isFailure(result)) {
      onDone(result as Exclude<T, TwoFactorChangeFailure>);
      return;
    }
    if (result.status === "reload") {
      onReload();
      return;
    }
    inFlight.current = false;
    setPending(false);
    if ("fieldErrors" in result) showFieldErrors(form, result.fieldErrors, setErrors);
    else setFormError(result.message);
  }

  /** The form with a dialog has no submit button, so Enter in a field opens the dialog like its trigger. */
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!confirm || !isImplicitSubmit({ key: event.key, target: event.target, isComposing: event.nativeEvent.isComposing })) return;
    event.preventDefault();
    const { form } = event.target as HTMLInputElement;
    if (form && !inFlight.current && validate(form)) setConfirmOpen(true);
  }

  function switchMethod() {
    setErrors({});
    setFormError(null);
    setMethod(method === "app" ? "recovery" : "app");
  }

  return (
    <CenteredCard title={title} description={description} focusTitle>
      {/* `post` keeps the password out of the address if the form is submitted before the script runs. */}
      <form id={formId} method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormAlert tone="error">{formError}</FormAlert>
        <div role="presentation" className="flex flex-col gap-4" onKeyDown={onKeyDown}>
          <InputField
            id="password"
            name="password"
            type="password"
            label="Password"
            autoComplete="current-password"
            required
            error={errors.password}
          />
          {method === "app" ? <AppCodeField key="app" error={errors.code} /> : <RecoveryCodeField key="recovery" error={errors.code} />}
        </div>
        <Button type="button" variant="link" className="self-start" onClick={switchMethod} disabled={pending} focusableWhenDisabled>
          {method === "app" ? "Use a recovery code" : "Use your authenticator app"}
        </Button>
        {confirm ? (
          <ConfirmDialog
            triggerLabel={submitLabel}
            pendingLabel={pendingLabel}
            triggerVariant="destructive"
            triggerSize="lg"
            title={confirm.title}
            description={confirm.description}
            confirmLabel={submitLabel}
            tone="destructive"
            form={formId}
            validate={validate}
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            pending={pending}
          />
        ) : (
          <SubmitButton pending={pending} size="lg">{pending ? pendingLabel : submitLabel}</SubmitButton>
        )}
        <Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={pending} focusableWhenDisabled>
          Cancel
        </Button>
      </form>
    </CenteredCard>
  );
}
