"use client";

import { useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/**
 * What the form gets: `close` closes the dialog, and moves focus to `focus` instead of the trigger when given (the
 * results on the page, for an action that can remove the trigger); `setBusy(true)` keeps the dialog open until
 * `setBusy(false)`, since closing it wouldn't stop an action in flight, only hide how it went.
 */
export type FormDialogControls = {
  close: (options?: { focus?: RefObject<HTMLElement | null> }) => void;
  setBusy: (busy: boolean) => void;
};

type FormDialogProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The trigger's text. */
  label: string;
  /** Hidden text after it that tells repeated row buttons apart (starts with a space or comma). */
  context?: string;
  title: string;
  description?: ReactNode;
  children: (controls: FormDialogControls) => ReactNode;
};

/** A button that opens a form in a dialog. The form starts fresh each time: closing discards it. */
export function FormDialog({ label, context, title, description, variant, size, children }: FormDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const focusAfterClose = useRef<RefObject<HTMLElement | null> | null>(null);

  function onOpenChange(next: boolean) {
    if (busy) return;
    focusAfterClose.current = null;
    setOpen(next);
  }

  const controls: FormDialogControls = {
    close({ focus } = {}) {
      focusAfterClose.current = focus ?? null;
      setOpen(false);
    },
    setBusy,
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant={variant} size={size} />}>
        {label}
        {context ? <span className="sr-only">{context}</span> : null}
      </DialogTrigger>
      <DialogContent finalFocus={() => focusAfterClose.current?.current ?? true}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <FormDialogBody controls={controls} render={children} />
      </DialogContent>
    </Dialog>
  );
}

function FormDialogBody({ controls, render }: { controls: FormDialogControls; render: FormDialogProps["children"] }) {
  return render(controls);
}
