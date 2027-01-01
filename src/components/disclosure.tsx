"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { isFilledIn } from "@/lib/forms/filled-in";

const FIELDS = "input, select, textarea";
const FIRST_FIELD = "input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)";

/**
 * What a render-prop panel gets: `close` collapses it and returns focus to the trigger, like Cancel;
 * `setBusy(true)` makes `close` do nothing until `setBusy(false)`, so a panel whose action is in
 * flight can't be dismissed as if it had been dropped.
 */
export type DisclosurePanel = { close: () => void; setBusy: (busy: boolean) => void };

type DisclosureProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The trigger's text, and the panel's name for screen readers. */
  label: string;
  /**
   * The panel's content. As a function it receives `close` and places its own Cancel (e.g. beside a
   * submit button), and the Disclosure leaves out the Cancel it would otherwise add below.
   */
  children: ReactNode | ((panel: DisclosurePanel) => ReactNode);
  cancelLabel?: string;
  defaultOpen?: boolean;
};

function RenderPanel({ render, ...panel }: DisclosurePanel & { render: (panel: DisclosurePanel) => ReactNode }) {
  return render(panel);
}

/**
 * A button that opens a panel in its own place. Opening moves focus to the first field and hides the button; Cancel
 * discards the panel's children and brings the button back with the focus on it, except while a render-prop panel is
 * busy (`setBusy`). A route the user leaves stays mounted in a hidden `<Activity>`: a panel with nothing filled in closes
 * then, while one with something in it is kept as it is, like any other form on the page.
 */
export function Disclosure({ label, children, cancelLabel = "Cancel", defaultOpen = false, variant = "outline", size }: DisclosureProps) {
  const panelId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const busy = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  /** Where the focus goes once the change is on the screen: neither can take it while it is hidden. */
  const focusNext = useRef<"field" | "trigger" | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "field") panelRef.current?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
    else if (target === "trigger") triggerRef.current?.focus();
  }, [open]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    return () => {
      if (!panel || busy.current) return;
      if (!isFilledIn(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(FIELDS))) setOpen(false);
    };
  }, []);

  const setBusy = useCallback((value: boolean) => {
    busy.current = value;
  }, []);

  function close() {
    if (busy.current) return;
    focusNext.current = "trigger";
    setOpen(false);
  }

  function show() {
    focusNext.current = "field";
    setOpen(true);
  }

  return (
    <div data-slot="disclosure" data-expanded={open || undefined}>
      <Button
        ref={triggerRef}
        type="button"
        variant={variant}
        size={size}
        aria-expanded={open}
        aria-controls={panelId}
        hidden={open}
        onClick={show}
      >
        {label}
      </Button>
      <div ref={panelRef} id={panelId} role="group" aria-label={label} hidden={!open}>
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
