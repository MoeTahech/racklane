"use client";

import Link from "next/link";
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

type Setup = { totpURI: string; recoveryCodes: string[] };
type Step = { name: "password"; message?: string } | ({ name: "app" } & Setup) | { name: "codes"; recoveryCodes: string[] };

/**
 * Password, then the authenticator app, then the recovery codes. The key and the codes live only in
 * this component's state. Two-factor is already on while the codes show, so that step comes before
 * `enabled`: a server render that arrives then must not replace the only copy of them.
 */
export function TwoFactorSetup({ enabled, pagePath, next }: { enabled: boolean; pagePath: string; next: string }) {
  const [step, setStep] = useState<Step>({ name: "password" });

  // The server decides again: two-factor may be on already, or the session over.
  const reload = () => hardNavigate(pagePath);

  if (step.name === "codes") {
    return (
      <CenteredCard
        title="Save your recovery codes"
        description="Two-factor sign-in is on. If you lose your phone, one of these codes signs you in instead. Each code works once, and you won't see them here again."
        focusTitle
      >
        <RecoveryCodes codes={step.recoveryCodes} onDone={() => hardNavigate(next)} />
      </CenteredCard>
    );
  }
  if (enabled) return <TwoFactorOn />;
  if (step.name === "app") {
    return (
      <AppStep
        totpURI={step.totpURI}
        onConfirmed={() => setStep({ name: "codes", recoveryCodes: step.recoveryCodes })}
        onRestart={(message) => setStep({ name: "password", message })}
        onReload={reload}
      />
    );
  }
  return <PasswordStep message={step.message} onStarted={(setup) => setStep({ name: "app", ...setup })} onReload={reload} />;
}

function TwoFactorOn() {
  return (
    <CenteredCard
      title="Two-factor sign-in is on"
      description="When you sign in, you enter a code from your authenticator app after your password."
    >
      <Link href="/account" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
        Back to your account
      </Link>
    </CenteredCard>
  );
}

/** `message` says why the setup came back to its start. */
function PasswordStep({
  message,
  onStarted,
  onReload,
}: {
  message?: string;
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
      description="Signing in will take your password and a code from an authenticator app on your phone. Enter your password to start."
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
  onConfirmed,
  onRestart,
  onReload,
}: {
  totpURI: string;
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
      title="Connect your app"
      description="Scan this QR code with an authenticator app, such as Google Authenticator or 1Password. Then enter the code the app shows."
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
