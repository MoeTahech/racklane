import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/**
 * While `pending` the button stays focusable (`aria-disabled`, not `disabled`), so focus doesn't
 * drop to `<body>` when the form submits; Base UI cancels its clicks, which also blocks a second
 * submit by Enter in a field. `disabled` alone still disables it natively.
 * `context` adds hidden text after the visible label, like `ConfirmDialog`'s `triggerContext`: use
 * it where a list repeats the same button.
 */
export function SubmitButton({
  pending,
  disabled,
  context,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "type" | "focusableWhenDisabled"> & {
  pending: boolean;
  /** Visually hidden text after the label that tells repeated row buttons apart (starts with a space or comma). */
  context?: string;
}) {
  return (
    <Button
      {...props}
      type="submit"
      disabled={pending || disabled}
      focusableWhenDisabled={pending}
      aria-busy={pending || undefined}
    >
      {children}
      {context ? <span className="sr-only">{context}</span> : null}
    </Button>
  );
}
