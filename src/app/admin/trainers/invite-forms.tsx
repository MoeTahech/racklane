"use client";

import {
  createContext,
  startTransition,
  use,
  useActionState,
  useOptimistic,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormAlert } from "@/components/form-alert";
import { FormDialog } from "@/components/form-dialog";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { useLeftAddress } from "@/lib/forms/left-address";
import { useStaleAfterNavigation } from "@/lib/forms/stale-after-navigation";
import { cn } from "@/lib/utils";
import {
  createInviteAction,
  resendInviteAction,
  revokeInviteAction,
  type InviteFormState,
} from "./actions";
import { describeInviteResult, type InviteResult, type InviteTarget } from "./invite-results";

const IDLE: InviteFormState = { status: "idle" };

export function CreateInviteForm({ onPendingChange }: { onPendingChange: (pending: boolean) => void }) {
  const [state, action, pending] = useActionState(async (previous: InviteFormState, formData: FormData) => {
    onPendingChange(true);
    try {
      return await createInviteAction(previous, formData);
    } finally {
      onPendingChange(false);
    }
  }, IDLE);
  const message = useStaleAfterNavigation(state) ? undefined : state.message;
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormField id="invite-email" label="Email">
        {(control) => (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input {...control} name="email" type="email" required maxLength={254} autoComplete="off" className="sm:flex-1" />
            <SubmitButton pending={pending}>{pending ? "Sending…" : "Send invite"}</SubmitButton>
          </div>
        )}
      </FormField>
      <FormAlert tone={state.status === "error" ? "error" : "success"}>{message}</FormAlert>
    </form>
  );
}

/** Opens the invite form in a dialog, which stays open with the result, ready for the next invite. */
export function InviteTrainer() {
  return (
    <FormDialog label="Invite a trainer" size="lg" title="Invite a trainer" description="They get an email with a link to join the team.">
      {({ setBusy }) => <CreateInviteForm onPendingChange={setBusy} />}
    </FormDialog>
  );
}

type InviteActionsContextValue = {
  run: (target: InviteTarget) => void;
  pending: InviteTarget | null;
  result: InviteResult;
  resultsRef: RefObject<HTMLDivElement | null>;
};

const InviteActionsContext = createContext<InviteActionsContextValue | null>(null);

function useInviteActions(): InviteActionsContextValue {
  const value = use(InviteActionsContext);
  if (!value) throw new Error("Invite actions must be rendered inside <InviteActionsProvider>");
  return value;
}

async function runInviteAction(_previous: InviteResult, target: InviteTarget): Promise<InviteResult> {
  const formData = new FormData();
  formData.set("inviteId", target.inviteId);
  const action = target.intent === "revoke" ? revokeInviteAction : resendInviteAction;
  const state = await action(IDLE, formData);
  return { ...state, intent: target.intent, email: target.email };
}

/**
 * Owns the row actions' state above the table, so results and the focus target survive the
 * refresh that removes a row's actions (e.g. after withdrawing). A result already shown before the
 * user left is gone when they come back with a link (`useStaleAfterNavigation`), and when the list goes to another
 * `address` (`useLeftAddress`).
 */
export function InviteActionsProvider({ address, children }: { address?: string; children: ReactNode }) {
  const resultsRef = useRef<HTMLDivElement>(null);
  const [result, dispatch] = useActionState(runInviteAction, IDLE);
  const [pending, setPending] = useOptimistic<InviteTarget | null>(null);
  const stale = useStaleAfterNavigation(result);
  const left = useLeftAddress(result, address);
  const shownResult = stale || left ? IDLE : result;

  function run(target: InviteTarget) {
    startTransition(() => {
      setPending(target);
      dispatch(target);
    });
  }

  return <InviteActionsContext value={{ run, pending, result: shownResult, resultsRef }}>{children}</InviteActionsContext>;
}

/** Result of the last invite row action; also the focus target after a confirmed withdrawal. */
export function InviteResults() {
  const { pending, result, resultsRef } = useInviteActions();
  const message = describeInviteResult(result, pending);
  return (
    <div ref={resultsRef} tabIndex={-1} className={cn("outline-none", message && "mb-3")}>
      <FormAlert tone={message?.tone ?? "info"}>{message?.text}</FormAlert>
    </div>
  );
}

export function InviteActions({
  inviteId,
  email,
  canRevoke,
  canResend,
}: {
  inviteId: string;
  email: string;
  canRevoke: boolean;
  canResend: boolean;
}) {
  const { run, pending, resultsRef } = useInviteActions();
  const resending = pending?.inviteId === inviteId && pending.intent === "resend";
  const revoking = pending?.inviteId === inviteId && pending.intent === "revoke";
  const context = ` invite for ${email}`;
  return (
    <div className="flex gap-2">
      {canResend ? (
        <form action={() => run({ intent: "resend", inviteId, email })}>
          <SubmitButton pending={resending} variant="secondary" context={context}>
            {resending ? "Sending…" : "Resend"}
          </SubmitButton>
        </form>
      ) : null}
      {canRevoke ? (
        <ConfirmDialog
          triggerLabel="Withdraw"
          triggerContext={context}
          pendingLabel="Withdrawing…"
          triggerVariant="secondary"
          title="Withdraw this invite?"
          description={`The link sent to ${email} will stop working. You can send a new invite later.`}
          confirmLabel="Withdraw invite"
          tone="destructive"
          action={() => run({ intent: "revoke", inviteId, email })}
          pending={revoking}
          finalFocus={resultsRef}
        />
      ) : null}
    </div>
  );
}
