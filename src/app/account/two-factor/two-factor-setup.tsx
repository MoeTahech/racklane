"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { CenteredCard } from "@/components/centered-card";
import { AppCodeField } from "@/components/code-fields";
import { CopyButton } from "@/components/copy-button";
import { FormAlert } from "@/components/form-alert";
import { InputField } from "@/components/form-field";
import { QrCode } from "@/components/qr-code";
import { RecoveryCodes } from "@/components/recovery-codes";
import { SubmitButton } from "@/components/submit-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { authResult, confirmSetupFailure, twoFactorSetupFailure } from "@/lib/auth/client-errors";
import { hardNavigate } from "@/lib/auth/navigation";
import { appCodeSchema, currentPasswordSchema, fieldErrors } from "@/lib/auth/schemas";
import { SETUP_KEY_HASH_HEADER, setupKeyHash } from "@/lib/auth/setup-key";
import { showFieldErrors } from "@/lib/forms/field-errors";
import { cn } from "@/lib/utils";
import { ManageTwoFactor, type AppChange } from "./manage-two-factor";

type Setup = { totpURI: string; recoveryCodes: string[] };

/** `replacing`: the setup follows the removal of an old app, so two-factor is off until it is done. */
type Step =
  /** What the server said: manage two-factor when it is on, else set it up. */
  | { name: "start"; returned?: boolean }
  | { name: "password"; message: string; replacing: boolean }
  /** `outcomeUnknown`: a try to turn it on got no answer, or a server error. */
  | ({ name: "app"; replacing: boolean; outcomeUnknown?: boolean } & Setup)
  | { name: "codes"; recoveryCodes: string[]; after: keyof typeof CODES_COPY }
  /** After such a try, the next one found two-factor on or the session over. */
  | { name: "may-be-on" };

const CODES_KEPT = "If you lose your phone, one of these codes signs you in instead. Each code works once, and you won't see them here again.";

const CODES_COPY = {
  setup: { title: "Save your recovery codes", description: `Two-factor sign-in is on. ${CODES_KEPT}` },
  "change-app": {
    title: "Save your new recovery codes",
    description: `Two-factor sign-in is on with your new app. Your old recovery codes no longer work. ${CODES_KEPT}`,
  },
  "new-codes": { title: "Save your new recovery codes", description: `Your old recovery codes no longer work. ${CODES_KEPT}` },
} as const;

const APP_REMOVED =
  "Two-factor sign-in is now off. Your old app was removed, but we couldn't start the setup of the new one. Enter your password to try again.";

/** Where "Change authenticator app" goes on: the QR step, or the password when the setup didn't start. */
export function stepAfterAppChange(result: AppChange): Step {
  if (result.status === "removed") return { name: "password", message: APP_REMOVED, replacing: true };
  return { name: "app", totpURI: result.totpURI, recoveryCodes: result.recoveryCodes, replacing: true };
}

/** Whether two-factor changed, or may have, since the server rendered the pages the browser keeps. */
export function changedSinceRender(step: Step): boolean {
  switch (step.name) {
    case "start":
      return false;
    case "password":
      return step.replacing;
    case "app":
      return step.replacing || step.outcomeUnknown === true;
    case "codes":
    case "may-be-on":
      return true;
  }
}

/**
 * Refreshes once the user has left the screen, so the page they went to and this one on the way back
 * don't show the old state. Never while the screen shows: that could replace a key or codes. The
 * cleanup runs when the route is hidden (`<Activity>`) or unmounted, not when the step changes.
 */
function useRefreshOnLeave(step: Step) {
  const { refresh } = useRouter();
  const shown = useRef(step);

  useLayoutEffect(() => {
    shown.current = step;
  }, [step]);

  useLayoutEffect(
    () => () => {
      if (changedSinceRender(shown.current)) refresh();
    },
    [refresh],
  );
}

type SetupProps = { enabled: boolean; isAdmin: boolean; pagePath: string; next: string };

/**
 * Sets two-factor up (password, authenticator app, recovery codes), or manages it when it is on. The
 * key and the codes live only in this component's state.
 */
export function TwoFactorSetup(props: SetupProps) {
  const [step, setStep] = useState<Step>({ name: "start" });
  useRefreshOnLeave(step);
  return <TwoFactorScreen {...props} step={step} onStep={setStep} />;
}

/**
 * `enabled` counts only at the start. It is what the server said when it last rendered the page: still
 * true while the app is being changed, and already true while the first recovery codes show. Neither
 * may replace the only copy of a key or of codes.
 */
export function TwoFactorScreen({
  enabled,
  isAdmin,
  pagePath,
  next,
  step,
  onStep,
}: SetupProps & { step: Step; onStep: (step: Step) => void }) {
  // The server decides again: two-factor may be on already, or the session over.
  const reload = () => hardNavigate(pagePath);

  if (step.name === "codes") {
    return (
      <CenteredCard {...CODES_COPY[step.after]} focusTitle>
        <RecoveryCodes
          codes={step.recoveryCodes}
          onDone={() => (step.after === "new-codes" ? onStep({ name: "start", returned: true }) : hardNavigate(next))}
        />
      </CenteredCard>
    );
  }
  if (step.name === "app") {
    const { replacing, recoveryCodes } = step;
    return (
      <AppStep
        totpURI={step.totpURI}
        replacing={replacing}
        outcomeUnknown={step.outcomeUnknown ?? false}
        onOutcomeUnknown={() => onStep({ ...step, outcomeUnknown: true })}
        onMayBeOn={() => onStep({ name: "may-be-on" })}
        onConfirmed={() => onStep({ name: "codes", recoveryCodes, after: replacing ? "change-app" : "setup" })}
        onRestart={(message) => onStep({ name: "password", message, replacing })}
        onReload={reload}
      />
    );
  }
  if (step.name === "may-be-on") {
    return (
      <CenteredCard
        title="Two-factor sign-in may be on"
        description="The recovery codes from this setup were never shown to you. Sign in, with a code from the app you just connected if you're asked for one. Then choose “Get new recovery codes”."
        focusTitle
      >
        <Button type="button" size="lg" className="w-full" onClick={reload}>
          Continue
        </Button>
      </CenteredCard>
    );
  }
  if (step.name === "start" && enabled) {
    return (
      <ManageTwoFactor
        isAdmin={isAdmin}
        returned={step.returned ?? false}
        onRecoveryCodes={(recoveryCodes) => onStep({ name: "codes", recoveryCodes, after: "new-codes" })}
        onAppChange={(result) => onStep(stepAfterAppChange(result))}
        onReload={reload}
      />
    );
  }
  const { message, replacing } = step.name === "password" ? step : { message: undefined, replacing: false };
  return (
    <PasswordStep
      message={message}
      replacing={replacing}
      onStarted={(setup) => onStep({ name: "app", replacing, ...setup })}
      onReload={reload}
    />
  );
}

/** `message` says why the setup came back to its start. */
function PasswordStep({
  message,
  replacing,
  onStarted,
  onReload,
}: {
  message?: string;
  replacing: boolean;
  onStarted: (setup: Setup) => void;
  onReload: () => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(message ?? null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const messageRef = useRef<HTMLDivElement>(null);

  // Coming back from the app step, the button that had focus is gone.
  useEffect(() => {
    if (message) messageRef.current?.focus();
  }, [message]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    setFormError(null);
    const parsed = currentPasswordSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      showFieldErrors(form, fieldErrors(parsed.error), setErrors);
      return;
    }
    setErrors({});
    inFlight.current = true;
    setPending(true);
    const { data, error } = await authResult(authClient.twoFactor.enable(parsed.data));
    if (data?.method === "totp") {
      onStarted({ totpURI: data.totpURI, recoveryCodes: data.backupCodes });
      return;
    }
    const failure = twoFactorSetupFailure(error);
    if (failure.kind === "reload") {
      onReload();
      return;
    }
    inFlight.current = false;
    setPending(false);
    if (failure.kind === "field") showFieldErrors(form, { password: failure.message }, setErrors);
    else setFormError(failure.message);
  }

  return (
    <CenteredCard
      title="Set up two-factor sign-in"
      // While an app is being replaced this stays when a later error takes the place of `message`.
      description={
        replacing
          ? "Two-factor sign-in is off because your old app was removed. Enter your password to connect your new app."
          : "Signing in will take your password and a code from an authenticator app on your phone. Enter your password to start."
      }
    >
      <div ref={messageRef} tabIndex={-1} className={cn("outline-none", formError && "mb-4")}>
        <FormAlert tone="error">{formError}</FormAlert>
      </div>
      {/* `post` keeps the password out of the address if the form is submitted before the script runs. */}
      <form method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <InputField
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          required
          error={errors.password}
        />
        <SubmitButton pending={pending} size="lg">{pending ? "Checking…" : "Continue"}</SubmitButton>
      </form>
    </CenteredCard>
  );
}

/** The key inside an `otpauth:` address, in groups of four for typing. */
function keyOf(totpURI: string): { key: string; grouped: string } {
  const key = new URL(totpURI).searchParams.get("secret") ?? "";
  return { key, grouped: key.replace(/.{4}(?=.)/g, "$& ") };
}

/** Turns two-factor on with the key on this screen only: another setup may have replaced it on the server. */
export async function confirmSetup(key: string, code: string) {
  const headers = { [SETUP_KEY_HASH_HEADER]: await setupKeyHash(key) };
  return authClient.twoFactor.verifyTotp({ code }, { headers });
}

export function AppStep({
  totpURI,
  replacing,
  outcomeUnknown,
  onOutcomeUnknown,
  onMayBeOn,
  onConfirmed,
  onRestart,
  onReload,
}: {
  totpURI: string;
  replacing: boolean;
  /** An earlier try on this screen may have turned two-factor on. */
  outcomeUnknown: boolean;
  onOutcomeUnknown: () => void;
  onMayBeOn: () => void;
  onConfirmed: () => void;
  onRestart: (message: string) => void;
  onReload: () => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const { key, grouped } = keyOf(totpURI);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    setFormError(null);
    const parsed = appCodeSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      showFieldErrors(form, fieldErrors(parsed.error), setErrors);
      return;
    }
    setErrors({});
    inFlight.current = true;
    setPending(true);
    const { error } = await authResult(confirmSetup(key, parsed.data.code));
    if (!error) {
      onConfirmed();
      return;
    }
    const failure = confirmSetupFailure(error, outcomeUnknown);
    if (failure.kind === "reload") {
      onReload();
      return;
    }
    if (failure.kind === "may-be-on") {
      onMayBeOn();
      return;
    }
    inFlight.current = false;
    setPending(false);
    if (failure.kind === "unknown") onOutcomeUnknown();
    if (failure.kind === "field") showFieldErrors(form, { code: failure.message }, setErrors);
    else if (failure.kind === "restart") onRestart(failure.message);
    else setFormError(failure.message);
  }

  return (
    <CenteredCard
      title={replacing ? "Connect your new app" : "Connect your app"}
      description={
        replacing
          ? "Your old app was removed, and two-factor sign-in is off until you finish this step. Scan this QR code with your new app. Then enter the code it shows."
          : "Scan this QR code with an authenticator app, such as Google Authenticator or 1Password. Then enter the code the app shows."
      }
      focusTitle
    >
      <div className="flex flex-col gap-6">
        <div className="flex justify-center">
          <QrCode value={totpURI} label="QR code for your authenticator app" />
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground">On this phone, or can&apos;t scan? Open your app from here, or enter this key in it:</p>
          <p className="font-mono wrap-anywhere select-all">{grouped}</p>
          <div className="flex flex-wrap items-start gap-2">
            <CopyButton text={key}>Copy key</CopyButton>
            <a href={totpURI} className={buttonVariants({ variant: "outline" })}>
              Open authenticator app
            </a>
          </div>
        </div>
        <form method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormAlert tone="error">{formError}</FormAlert>
          <AppCodeField error={errors.code} />
          <SubmitButton pending={pending} size="lg">{pending ? "Turning on…" : "Turn on"}</SubmitButton>
        </form>
      </div>
    </CenteredCard>
  );
}
