"use client";

import type { ReactNode } from "react";
import type { MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
import { useActionResults } from "./action-results";
import { FormDialog, type FormDialogProps } from "./form-dialog";

type FormPanelProps = Omit<FormDialogProps, "onOpenChange" | "fallbackFocus" | "children"> & {
  /** Renders the form; hand the options to its `useMembershipForm`. */
  children: (options: Required<MembershipFormOptions>) => ReactNode;
};

/**
 * A button that opens a `useMembershipForm` form in a side panel, or with `look="dialog"` in a dialog. After a success
 * it closes, and the message shows and gets the focus in the page's `ActionResults`, since the button may be gone or say
 * something else. After an error it stays open and the form shows it; the page gets the message too, for the case that
 * the refresh after it takes the button away. Opening or closing it clears what the page shows.
 */
export function FormPanel({ children, look = "panel", ...dialog }: FormPanelProps) {
  const { report, resultsRef } = useActionResults();
  return (
    <FormDialog {...dialog} look={look} fallbackFocus={resultsRef} onOpenChange={() => report({ status: "idle" })}>
      {({ close, setBusy }) =>
        children({
          onStart: () => setBusy(true),
          onSettled: (outcome) => {
            setBusy(false);
            const succeeded = outcome.status === "success";
            if (succeeded) close({ focus: resultsRef });
            report(outcome, { focus: succeeded });
          },
        })
      }
    </FormDialog>
  );
}
