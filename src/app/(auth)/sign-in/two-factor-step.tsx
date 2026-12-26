"use client";

import { useRef, useState, type FormEvent } from "react";
import { CenteredCard } from "@/components/centered-card";
import { AppCodeField, RecoveryCodeField } from "@/components/code-fields";
import { FormAlert } from "@/components/form-alert";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { authResult, twoFactorFailure } from "@/lib/auth/client-errors";
import { hardNavigate } from "@/lib/auth/navigation";
import { appCodeSchema, fieldErrors, recoveryCodeSchema } from "@/lib/auth/schemas";
import { showFieldErrors } from "@/lib/forms/field-errors";

type Method = "app" | "recovery";

const COPY: Record<Method, { title: string; description: string; switchTo: string }> = {
  app: {
    title: "Enter your code",
    description: "Open your authenticator app and enter the code it shows.",
    switchTo: "Use a recovery code",
  },
  recovery: {
    title: "Use a recovery code",
    description: "Enter one of the codes you saved when you set up two-factor sign-in. Each code works once.",
    switchTo: "Use your authenticator app",
  },
};

/** The second step of a sign-in. `onRestart` goes back to the password with a message saying why. */
export function TwoFactorStep({ next, onRestart }: { next: string; onRestart: (message: string) => void }) {
  const [method, setMethod] = useState<Method>("app");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // The loser of two submits at once is sent back to the password, so the second one must never start.
  const inFlight = useRef(false);
  const copy = COPY[method];

  function switchMethod() {
    if (inFlight.current) return;
    setErrors({});
    setFormError(null);
    setMethod(method === "app" ? "recovery" : "app");
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    setFormError(null);
    const schema = method === "app" ? appCodeSchema : recoveryCodeSchema;
    const parsed = schema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      showFieldErrors(form, fieldErrors(parsed.error), setErrors);
      return;
    }
    setErrors({});
    inFlight.current = true;
    setPending(true);
    const { error } = await authResult(
      method === "app" ? authClient.twoFactor.verifyTotp(parsed.data) : authClient.twoFactor.verifyBackupCode(parsed.data),
    );
    const failure = error ? twoFactorFailure(error) : null;
    if (!failure || failure.kind === "signed-in") {
      hardNavigate(next);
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
      key={method}
      title={copy.title}
      description={copy.description}
      focusTitle
      footer={
        <Button type="button" variant="link" onClick={switchMethod} disabled={pending} focusableWhenDisabled>
          {copy.switchTo}
        </Button>
      }
    >
      <form method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormAlert tone="error">{formError}</FormAlert>
        {method === "app" ? <AppCodeField error={errors.code} /> : <RecoveryCodeField error={errors.code} />}
        <SubmitButton pending={pending} size="lg">{pending ? "Signing in…" : "Sign in"}</SubmitButton>
      </form>
    </CenteredCard>
  );
}
