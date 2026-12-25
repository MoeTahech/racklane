"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CenteredCard } from "@/components/centered-card";
import { AppCodeField } from "@/components/code-fields";
import { CopyButton } from "@/components/copy-button";
import { FormAlert } from "@/components/form-alert";
import { InputField } from "@/components/form-field";
import { QrCode } from "@/components/qr-code";
import { RecoveryCodes } from "@/components/recovery-codes";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { authResult, twoFactorSetupFailure } from "@/lib/auth/client-errors";
import { hardNavigate } from "@/lib/auth/navigation";
import { appCodeSchema, currentPasswordSchema, fieldErrors } from "@/lib/auth/schemas";
import { showFieldErrors } from "@/lib/forms/field-errors";
import { cn } from "@/lib/utils";
import { ManageTwoFactor, type AppChange } from "./manage-two-factor";

type Setup = { totpURI: string; recoveryCodes: string[] };

/** `replacing`: the setup follows the removal of an old app, so two-factor is off until it is done. */
type Step =
  /** What the server said: manage two-factor when it is on, else set it up. */
  | { name: "start"; returned?: boolean }
  | { name: "password"; message: string; replacing: boolean }
  | ({ name: "app"; replacing: boolean } & Setup)
  | { name: "codes"; recoveryCodes: string[]; after: keyof typeof CODES_COPY };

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

type SetupProps = { enabled: boolean; isAdmin: boolean; pagePath: string; next: string };

/**
 * Sets two-factor up (password, authenticator app, recovery codes), or manages it when it is on. The
 * key and the codes live only in this component's state.
 */
export function TwoFactorSetup(props: SetupProps) {
  const [step, setStep] = useState<Step>({ name: "start" });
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
        onConfirmed={() => onStep({ name: "codes", recoveryCodes, after: replacing ? "change-app" : "setup" })}
        onRestart={(message) => onStep({ name: "password", message, replacing })}
        onReload={reload}
      />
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

export function AppStep({
  totpURI,
  replacing,
  onConfirmed,
  onRestart,
  onReload,
}: {
  totpURI: string;
  replacing: boolean;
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
    const { error } = await authResult(authClient.twoFactor.verifyTotp(parsed.data));
    if (!error) {
      onConfirmed();
      return;
    }
    const failure = twoFactorSetupFailure(error);
    if (failure.kind === "reload") {
      onReload();
      return;
    }
    inFlight.current = false;
    setPending(false);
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
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormAlert tone="error">{formError}</FormAlert>
          <AppCodeField error={errors.code} />
          <SubmitButton pending={pending} size="lg">{pending ? "Turning on…" : "Turn on"}</SubmitButton>
        </form>
      </div>
    </CenteredCard>
  );
}
