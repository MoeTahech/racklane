"use client";

import { useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/**
 * What the form gets: `close` closes the dialog, and moves focus to `focus` instead of the trigger when given (the
 * results on the page, for an action that can remove the trigger); `setBusy(true)` keeps the dialog open until
 * `setBusy(false)`, since closing it wouldn't stop an action in flight, only hide how it went.
 */
export type FormDialogControls = {
  close: (options?: { focus?: RefObject<HTMLElement | null> }) => void;
  setBusy: (busy: boolean) => void;
};

export type FormDialogProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The trigger's text. */
  label: string;
  /** Hidden text after it that tells repeated row buttons apart (starts with a space or comma). */
  context?: string;
  title: string;
  description?: ReactNode;
  /** `panel` slides in from the right and is as high as the window, for a longer form. A phone's screen it fills. */
  look?: "dialog" | "panel";
  /** Called when the person opens or closes it, not when the form does. */
  onOpenChange?: (open: boolean) => void;
  /** Gets the focus when the dialog goes away together with its button, e.g. after a refresh that no longer offers it. */
  fallbackFocus?: RefObject<HTMLElement | null>;
  children: (controls: FormDialogControls) => ReactNode;
};

/** A button that opens a form in a dialog. The form starts fresh each time: closing discards it. */
export function FormDialog({
  label,
  context,
  title,
  description,
  look = "dialog",
  variant,
  size,
  onOpenChange: onOpenChangeProp,
  fallbackFocus,
  children,
}: FormDialogProps) {
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusAfterClose = useRef<RefObject<HTMLElement | null> | null>(null);

  function onOpenChange(next: boolean) {
    if (busy.current) return;
    focusAfterClose.current = null;
    setOpen(next);
    onOpenChangeProp?.(next);
  }

  function finalFocus(): HTMLElement | true {
    const target = focusAfterClose.current?.current;
    if (target) return target;
    return (!trigger.current?.isConnected && fallbackFocus?.current) || true;
  }

  const controls: FormDialogControls = {
    close({ focus } = {}) {
      focusAfterClose.current = focus ?? null;
      setOpen(false);
    },
    setBusy(next) {
      busy.current = next;
    },
  };

  const button = <Button ref={trigger} variant={variant} size={size} />;
  const buttonText = (
    <>
      {label}
      {context ? <span className="sr-only">{context}</span> : null}
    </>
  );

  if (look === "panel") {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger render={button}>{buttonText}</SheetTrigger>
        <SheetContent
          finalFocus={finalFocus}
          showCloseButton={false}
          className="scroll-py-6 gap-6 overflow-y-auto overscroll-contain p-5 outline-none *:shrink-0 data-[side=right]:w-full sm:p-8 data-[side=right]:sm:max-w-120"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <SheetTitle className="display-heading text-3xl wrap-anywhere">{title}</SheetTitle>
              {description ? <SheetDescription className="mt-1 text-[0.9375rem] wrap-anywhere">{description}</SheetDescription> : null}
            </div>
            <SheetClose render={<Button variant="secondary" />}>Close</SheetClose>
          </div>
          <FormDialogBody controls={controls} render={children} />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={button}>{buttonText}</DialogTrigger>
      <DialogContent finalFocus={finalFocus}>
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
