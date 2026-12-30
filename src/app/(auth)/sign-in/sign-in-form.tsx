"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { CenteredCard } from "@/components/centered-card";
import { FormAlert } from "@/components/form-alert";
import { InputField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { TextLink } from "@/components/text-link";
import { authClient } from "@/lib/auth/client";
import { authResult, describeAuthError } from "@/lib/auth/client-errors";
import { hardNavigate } from "@/lib/auth/navigation";
import { APP_NAME } from "@/lib/brand";
import { showFieldErrors } from "@/lib/forms/field-errors";
import { useFocusOnResult } from "@/lib/forms/focus-on-result";
import { afterSignInPath, authPageHref, verificationCallbackURL } from "@/lib/auth/redirect";
import { fieldErrors, signInSchema } from "@/lib/auth/schemas";
import { cn } from "@/lib/utils";
import { ResendVerification } from "../resend-verification";
import { TwoFactorStep } from "./two-factor-step";

const INVALID_CREDENTIALS = "Incorrect email or password.";

export function SignInForm() {
  const params = useSearchParams();
  const next = afterSignInPath(params.get("next"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** The email of a sign-in that passed the password; `step` says whether it still waits for a code. */
  const [email, setEmail] = useState<string>();
  const [step, setStep] = useState<"password" | "code">("password");
  const messageRef = useRef<HTMLDivElement>(null);
  const focusMessage = useFocusOnResult(messageRef, step === "password" && formError !== null);

  function backToPassword(message: string) {
    focusMessage();
    setFormError(message);
    setStep("password");
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setUnverifiedEmail(null);
    const parsed = signInSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      showFieldErrors(event.currentTarget, fieldErrors(parsed.error), setErrors);
      return;
    }
    setErrors({});
    setPending(true);
    const { data, error } = await authResult(authClient.signIn.email(parsed.data));
    if (error) {
      setPending(false);
      if (error.status === 403) {
        setUnverifiedEmail(parsed.data.email);
        return;
      }
      setFormError(describeAuthError(error, INVALID_CREDENTIALS));
      return;
    }
    if ("twoFactorRedirect" in data && data.twoFactorRedirect) {
      setPending(false);
      setEmail(parsed.data.email);
      setStep("code");
      return;
    }
    hardNavigate(next);
  }

  if (step === "code") return <TwoFactorStep next={next} onRestart={backToPassword} />;

  return (
    <CenteredCard
      title="Sign in"
      description="Pick up where you left off."
      footer={
        <>
          New to {APP_NAME}?{" "}
          <TextLink href={authPageHref("/sign-up", next)}>Create an account</TextLink>
        </>
      }
    >
      <div ref={messageRef} tabIndex={-1} className={cn("outline-none", formError && "mb-4")}>
        <FormAlert tone="error">{formError}</FormAlert>
      </div>
      <form method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormAlert tone="info">
          {unverifiedEmail ? "Please verify your email address first. We've sent a new link to your inbox." : null}
        </FormAlert>
        {unverifiedEmail ? <ResendVerification email={unverifiedEmail} callbackURL={verificationCallbackURL(next)} /> : null}
        <InputField
          id="email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          defaultValue={email}
          required
          error={errors.email}
        />
        {/* Beside the label, but after the field in the page, so Tab goes from the email to the password. */}
        <div className="relative">
          <InputField
            id="password"
            name="password"
            type="password"
            label="Password"
            autoComplete="current-password"
            required
            error={errors.password}
          />
          <TextLink href="/forgot-password" className="absolute -top-0.5 right-0 text-sm leading-6">
            Forgot password?
          </TextLink>
        </div>
        <SubmitButton pending={pending} size="lg">{pending ? "Signing in…" : "Sign in"}</SubmitButton>
      </form>
    </CenteredCard>
  );
}
