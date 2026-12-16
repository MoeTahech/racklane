import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/**
 * While `pending` the button stays focusable (`aria-disabled`, not `disabled`), so focus doesn't
 * drop to `<body>` when the form submits; Base UI cancels its clicks, which also blocks a second
 * submit by Enter in a field. `disabled` alone still disables it natively.
 */
export function SubmitButton({ pending, disabled, ...props }: Omit<ComponentProps<typeof Button>, "type" | "focusableWhenDisabled"> & { pending: boolean }) {
  return (
    <Button
      {...props}
      type="submit"
      disabled={pending || disabled}
      focusableWhenDisabled={pending}
      aria-busy={pending || undefined}
    />
  );
}
