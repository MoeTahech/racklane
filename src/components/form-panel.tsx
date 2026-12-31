"use client";

import type { ReactNode } from "react";
import type { MembershipFormOptions } from "@/lib/memberships-ui/use-membership-form";
import { useActionResults } from "./action-results";
import { FormDialog, type FormDialogProps } from "./form-dialog";

type FormPanelProps = Omit<FormDialogProps, "look" | "onOpenChange" | "fallbackFocus" | "children"> & {
  /** Renders the form; hand the options to its `useMembershipForm`. */
  children: (options: Required<MembershipFormOptions>) => ReactNode;
};

/**
 * A button that opens a `useMembershipForm` form in a side panel. After a success the panel closes, and the message
 * shows and gets the focus in the page's `ActionResults`, since the button may be gone or say something else. After an
 * error the panel stays open and the form shows it; the page gets the message too, for the case that the refresh after
 * it takes the panel away. Opening or closing the panel clears what the page shows.
 */
export function FormPanel({ children, ...dialog }: FormPanelProps) {
  const { report, resultsRef } = useActionResults();
  return (
    <FormDialog {...dialog} look="panel" fallbackFocus={resultsRef} onOpenChange={() => report({ status: "idle" })}>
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
