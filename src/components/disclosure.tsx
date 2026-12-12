"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

const FIRST_FIELD = "input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)";

type DisclosureProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The trigger's text. */
  label: string;
  children: ReactNode;
  cancelLabel?: string;
  defaultOpen?: boolean;
  /** Other buttons that sit beside the trigger, so the opened panel still starts on its own line below them. */
  actions?: ReactNode;
};

/**
 * A button that reveals a panel in place. Opening from the trigger moves focus to the first field;
 * the trigger (while open) and Cancel both collapse the panel, discard its children and keep focus
 * on the trigger. The state is
 * plain React state, so it survives Activity hiding like any other form on the page.
 */
export function Disclosure({ label, children, cancelLabel = "Cancel", defaultOpen = false, variant = "outline", size, actions }: DisclosureProps) {
  const panelId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusFirstField = useRef(false);

  useEffect(() => {
    if (!open || !focusFirstField.current) return;
    focusFirstField.current = false;
    panelRef.current?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
  }, [open]);

  function close() {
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
    <div data-slot="disclosure" className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button ref={triggerRef} type="button" variant={variant} size={size} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
          {label}
        </Button>
        {actions}
      </div>
      <div ref={panelRef} id={panelId} hidden={!open}>
        {open ? (
          <div className="flex flex-col gap-3">
            {children}
            <div>
              <Button type="button" variant="outline" onClick={close}>
                {cancelLabel}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
