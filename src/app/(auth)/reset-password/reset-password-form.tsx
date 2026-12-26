"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { CenteredCard } from "@/components/centered-card";
import { FormAlert } from "@/components/form-alert";
import { InputField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { TextLink } from "@/components/text-link";
import { buttonVariants } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { authResult, BREACHED_PASSWORD_MESSAGE, resetPasswordFailure } from "@/lib/auth/client-errors";
import { fieldErrors, newPasswordSchema, PASSWORD_HINT, PASSWORD_MIN_LENGTH } from "@/lib/auth/schemas";
import { showFieldErrors } from "@/lib/forms/field-errors";
import { useFocusOnResult } from "@/lib/forms/focus-on-result";
import { cn } from "@/lib/utils";

const LINK_INVALID = "This reset link is invalid or has expired.";

export function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(!token || params.has("error"));
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const messageRef = useRef<HTMLDivElement>(null);
  const focusMessage = useFocusOnResult(messageRef, linkInvalid);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const form = event.currentTarget;
    setFormError(null);
    const parsed = newPasswordSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      showFieldErrors(form, fieldErrors(parsed.error), setErrors);
      return;
    }
    setErrors({});
    setPending(true);
    const { error } = await authResult(authClient.resetPassword({ newPassword: parsed.data.password, token }));
    setPending(false);
    if (error) {
      const failure = resetPasswordFailure(error);
      if (failure.kind === "breached") {
        showFieldErrors(form, { password: BREACHED_PASSWORD_MESSAGE }, setErrors);
      } else if (failure.kind === "link-invalid") {
        focusMessage();
        setLinkInvalid(true);
      } else {
        setFormError(failure.message);
      }
      return;
    }
    setDone(true);
  }

  const message = done
    ? "Your password has been changed and you've been signed out on all devices."
    : linkInvalid
      ? LINK_INVALID
      : formError;

  return (
    <CenteredCard
      title={done ? "Password updated" : linkInvalid ? "This link has expired" : "Choose a new password"}
      focusTitle={done}
      footer={done ? undefined : <TextLink href="/forgot-password">Request a new link</TextLink>}
    >
      <div className="flex flex-col">
        <div ref={messageRef} tabIndex={-1} className={cn("outline-none", message && "mb-4")}>
          <FormAlert tone={done ? "success" : "error"}>{message}</FormAlert>
        </div>
        {done ? (
          <Link href="/sign-in" className={buttonVariants({ size: "lg", className: "w-full" })}>
            Sign in
          </Link>
        ) : linkInvalid ? null : (
          <form method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            <InputField
              id="password"
              name="password"
              type="password"
              label="New password"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              hint={PASSWORD_HINT}
              error={errors.password}
            />
            <InputField
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              label="Confirm new password"
              autoComplete="new-password"
              required
              error={errors.confirmPassword}
            />
            <SubmitButton pending={pending} size="lg">{pending ? "Saving…" : "Update password"}</SubmitButton>
          </form>
        )}
      </div>
    </CenteredCard>
  );
}
