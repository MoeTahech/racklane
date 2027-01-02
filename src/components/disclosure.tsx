"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { LeadRow } from "./lead-row";
import { cn } from "@/lib/utils";

const FIRST_FIELD = "input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)";

type ButtonVariant = ComponentProps<typeof Button>["variant"];

/**
 * What a render-prop panel gets: `close` collapses it and returns focus to the trigger, like Cancel;
 * `setBusy(true)` disables the trigger and makes `close` do nothing until `setBusy(false)`, so a
 * panel whose action is in flight can't be dismissed as if it had been dropped.
 */
export type DisclosurePanel = { close: () => void; setBusy: (busy: boolean) => void };

type DisclosureProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The trigger's text. */
  label: string;
  /**
   * The panel's content. As a function it receives `close` and places its own Cancel (e.g. beside a
   * submit button), and the Disclosure leaves out the Cancel it would otherwise add below.
   */
  children: ReactNode | ((panel: DisclosurePanel) => ReactNode);
  cancelLabel?: string;
  defaultOpen?: boolean;
  /** The trigger's variant while the panel is open; `variant` when not given. */
  openVariant?: ButtonVariant;
  /** Other buttons that sit beside the trigger, so the opened panel still starts on its own line below them. */
  actions?: ReactNode;
  /** What the trigger is about, before it: beside the buttons where there is room, else above them. */
  lead?: ReactNode;
};

function RenderPanel({ render, ...panel }: DisclosurePanel & { render: (panel: DisclosurePanel) => ReactNode }) {
  return render(panel);
}

/**
 * A button that reveals a panel in place. Opening from the trigger moves focus to the first field;
 * the trigger (while open) and Cancel both collapse the panel, discard its children and keep focus
 * on the trigger, except while a render-prop panel is busy (`setBusy`). The state is plain React state, so it survives Activity hiding like any other
 * form on the page.
 */
export function Disclosure({
  label,
  children,
  cancelLabel = "Cancel",
  defaultOpen = false,
  variant = "outline",
  openVariant,
  size,
  actions,
  lead,
}: DisclosureProps) {
  const panelId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [busy, setBusy] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusFirstField = useRef(false);

  useEffect(() => {
    if (!open || !focusFirstField.current) return;
    focusFirstField.current = false;
    panelRef.current?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
  }, [open]);

  function close() {
    if (busy) return;
    focusFirstField.current = false;
    setOpen(false);
    triggerRef.current?.focus();
  }

  function toggle() {
    if (open) {
      close();
      return;
    }
    focusFirstField.current = true;
    setOpen(true);
  }

  return (
    <div data-slot="disclosure" className={cn("flex flex-col", lead ? "gap-5" : "gap-3")}>
      <LeadRow lead={lead}>
        <Button
          ref={triggerRef}
          type="button"
          variant={open ? (openVariant ?? variant) : variant}
          size={size}
          aria-expanded={open}
          aria-controls={panelId}
          disabled={busy}
          onClick={toggle}
        >
          {label}
        </Button>
        {actions}
      </LeadRow>
      <div ref={panelRef} id={panelId} hidden={!open}>
        {open ? (
          typeof children === "function" ? (
            <RenderPanel render={children} close={close} setBusy={setBusy} />
          ) : (
            <div className="flex flex-col gap-3">
              {children}
              <div>
                <Button type="button" variant="outline" onClick={close}>
                  {cancelLabel}
                </Button>
              </div>
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
