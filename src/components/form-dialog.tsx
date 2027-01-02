"use client";

import { useRef, useState, type ComponentProps, type ReactElement, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * What the form gets: `close` closes the dialog, and moves focus to `focus` instead of what opened it when given (the
 * results on the page, for an action that can remove the opener); `setBusy(true)` keeps the dialog open until
 * `setBusy(false)`, since closing it wouldn't stop an action in flight, only hide how it went.
 */
export type FormDialogControls = {
  close: (options?: { focus?: RefObject<HTMLElement | null> }) => void;
  setBusy: (busy: boolean) => void;
};

type FormDialogContent = {
  title: string;
  description?: ReactNode;
  /** `panel` slides in from the right and is as high as the window, for a longer form. A phone's screen it fills. */
  look?: "dialog" | "panel";
  /** A wider `dialog`, for a form with two fields side by side. */
  wide?: boolean;
  children: (controls: FormDialogControls) => ReactNode;
};

export type FormDialogProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> &
  FormDialogContent & {
    /** The trigger's text. */
    label: string;
    /** Hidden text after it that tells repeated row buttons apart (starts with a space or comma). */
    context?: string;
    /** Called when the person opens or closes it, not when the form does. */
    onOpenChange?: (open: boolean) => void;
    /** Gets the focus when the dialog goes away together with its button, e.g. after a refresh that no longer offers it. */
    fallbackFocus?: RefObject<HTMLElement | null>;
  };

/** A button that opens a form in a dialog. The form starts fresh each time: closing discards it. */
export function FormDialog({ label, context, variant, size, onOpenChange, fallbackFocus, ...content }: FormDialogProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <FormDialogShell
      {...content}
      open={open}
      onOpenChange={(next, closedByForm) => {
        setOpen(next);
        if (!closedByForm) onOpenChange?.(next);
      }}
      returnFocus={() => (!button.current?.isConnected && fallbackFocus?.current) || true}
      trigger={<Button ref={button} variant={variant} size={size} />}
      triggerText={
        <>
          {label}
          {context ? <span className="sr-only">{context}</span> : null}
        </>
      }
    />
  );
}

type OpenedFormDialogProps = FormDialogContent & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What opened it: gets the focus back, or `fallbackFocus` when it is gone. */
  opener: RefObject<HTMLElement | null>;
  fallbackFocus?: RefObject<HTMLElement | null>;
};

/** The same dialog without a button of its own, for one that a row's menu opens (`RowMenu`). */
export function OpenedFormDialog({ onOpenChange, opener, fallbackFocus, ...content }: OpenedFormDialogProps) {
  return (
    <FormDialogShell
      {...content}
      onOpenChange={onOpenChange}
      returnFocus={() => (opener.current?.isConnected ? opener.current : fallbackFocus?.current) ?? true}
    />
  );
}

type FormDialogShellProps = FormDialogContent & {
  open: boolean;
  onOpenChange: (open: boolean, closedByForm: boolean) => void;
  /** Where the focus goes when the form names nothing; `true` leaves it to the dialog, which knows its trigger. */
  returnFocus: () => HTMLElement | true;
  trigger?: ReactElement;
  triggerText?: ReactNode;
};

function FormDialogShell({
  title,
  description,
  look = "dialog",
  wide,
  children,
  open,
  onOpenChange: setOpen,
  returnFocus,
  trigger,
  triggerText,
}: FormDialogShellProps) {
  const busy = useRef(false);
  const focusAfterClose = useRef<RefObject<HTMLElement | null> | null>(null);

  function onOpenChange(next: boolean) {
    if (busy.current) return;
    focusAfterClose.current = null;
    setOpen(next, false);
  }

  const finalFocus = () => focusAfterClose.current?.current ?? returnFocus();

  const controls: FormDialogControls = {
    close({ focus } = {}) {
      focusAfterClose.current = focus ?? null;
      setOpen(false, true);
    },
    setBusy(next) {
      busy.current = next;
    },
  };

  if (look === "panel") {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        {trigger ? <SheetTrigger render={trigger}>{triggerText}</SheetTrigger> : null}
        <SheetContent
          finalFocus={finalFocus}
          showCloseButton={false}
          className="scroll-py-6 gap-4 overflow-y-auto overscroll-contain px-(--form-x) pt-5 pb-(--form-bottom) outline-none [--form-bottom:--spacing(5)] [--form-x:--spacing(5)] data-[side=right]:w-full sm:pt-5.5 sm:[--form-x:--spacing(7)] data-[side=right]:sm:max-w-120"
        >
          <div className="flex shrink-0 items-start justify-between gap-4">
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
      {trigger ? <DialogTrigger render={trigger}>{triggerText}</DialogTrigger> : null}
      {/* A form with a footer (`FootedForm`) takes the height that is left, so its fields are what scrolls. */}
      <DialogContent
        finalFocus={finalFocus}
        className={cn(
          "[--form-bottom:--spacing(6)] [--form-x:--spacing(6)] has-data-[slot=form-footer]:flex has-data-[slot=form-footer]:flex-col",
          wide && "max-w-120",
        )}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <FormDialogBody controls={controls} render={children} />
      </DialogContent>
    </Dialog>
  );
}

function FormDialogBody({ controls, render }: { controls: FormDialogControls; render: FormDialogContent["children"] }) {
  return render(controls);
}
