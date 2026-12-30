"use client";

import { useActionState, useEffect, useId, useState, type FormEvent } from "react";
import { useActionResults } from "@/components/action-results";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormAlert } from "@/components/form-alert";
import { FormDialog } from "@/components/form-dialog";
import { SelectField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { NativeSelectOption } from "@/components/ui/native-select";
import { ROLE_LABELS, ROLES, type AppRole } from "@/lib/auth/constants";
import { hardNavigate } from "@/lib/auth/navigation";
import { useStaleAfterNavigation } from "@/lib/forms/stale-after-navigation";
import { changeRoleAction, type RoleFormState } from "./actions";
import { needsSelfDemotionConfirm, parseRole } from "./role-confirm";

type RoleTarget = { userId: string; userName: string; role: AppRole; isSelf: boolean };

type RoleFormProps = RoleTarget & {
  /** The role was saved (or was already this one): the message to show on the page, since the form goes away. */
  onSaved: (message: string) => void;
  onPendingChange: (pending: boolean) => void;
};

/** The role form, in the dialog. It stays there with the message when the role can't be changed. */
export function RoleForm({ userId, userName, role, isSelf, onSaved, onPendingChange }: RoleFormProps) {
  const formId = useId();
  const [state, action, pending] = useActionState<RoleFormState, FormData>(
    async (previous, formData) => {
      onPendingChange(true);
      try {
        const next = await changeRoleAction(previous, formData);
        if (next.status === "success") onSaved(`${userName}: ${next.message ?? "Role updated."}`);
        return next;
      } finally {
        onPendingChange(false);
      }
    },
    { status: "idle" },
  );
  const [selected, setSelected] = useState<AppRole>(role);
  const stale = useStaleAfterNavigation(state);
  const message = state.status === "error" && !stale ? state.message : undefined;

  useEffect(() => {
    if (state.status === "signed-out") hardNavigate("/sign-in");
  }, [state.status]);

  function syncAfterReset(event: FormEvent<HTMLFormElement>) {
    const select = event.currentTarget.elements.namedItem("role");
    // The reset event fires before the fields reset; read the select once it has.
    queueMicrotask(() => {
      if (select instanceof HTMLSelectElement) setSelected(parseRole(select.value) ?? role);
    });
  }

  return (
    <form id={formId} action={action} onReset={syncAfterReset} className="flex flex-col gap-5">
      <input type="hidden" name="userId" value={userId} />
      <SelectField
        id={`${formId}-role`}
        name="role"
        label="Role"
        defaultValue={role}
        onChange={(event) => setSelected(parseRole(event.target.value) ?? role)}
        className="w-full"
      >
        {ROLES.map((value) => (
          <NativeSelectOption key={value} value={value}>
            {ROLE_LABELS[value]}
          </NativeSelectOption>
        ))}
      </SelectField>
      <FormAlert tone="error">{message}</FormAlert>
      <div className="flex flex-wrap gap-2">
        {needsSelfDemotionConfirm({ isSelf, selected }) ? (
          <ConfirmDialog
            triggerLabel="Save"
            pendingLabel="Saving…"
            triggerVariant="default"
            title="Remove your own admin access?"
            description="You'll be signed out on all your devices and lose access to the admin area. Only another admin can give it back."
            confirmLabel="Change my role"
            tone="destructive"
            form={formId}
            pending={pending}
          />
        ) : (
          <SubmitButton pending={pending}>{pending ? "Saving…" : "Save"}</SubmitButton>
        )}
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
      </div>
    </form>
  );
}

/**
 * Opens the role form in a dialog. A saved role closes it and shows on the page, in the list's `ActionResults`, which
 * also gets the focus: with a role filter the person's row, and this button with it, may be gone.
 */
export function ChangeRole(target: RoleTarget) {
  const { report, resultsRef } = useActionResults();
  const { userName, role, isSelf } = target;
  return (
    <FormDialog
      label="Change role"
      context={` of ${userName}`}
      variant="secondary"
      title="Change role"
      description={`${isSelf ? "You are" : `${userName} is`} ${role === "ADMIN" ? "an" : "a"} ${ROLE_LABELS[role].toLowerCase()} now.`}
    >
      {({ close, setBusy }) => (
        <RoleForm
          {...target}
          onPendingChange={setBusy}
          onSaved={(message) => {
            close({ focus: resultsRef });
            report({ status: "success", message }, { focus: true });
          }}
        />
      )}
    </FormDialog>
  );
}
