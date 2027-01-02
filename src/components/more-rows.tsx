"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";

type MoreRowsProps = {
  /** The button's words while the list is short, e.g. "Show all 9 payments". */
  more: string;
  /** The table. Its rows that wait behind the button are hidden by CSS alone, and the first of them has `data-first-more`. */
  children: ReactNode;
};

/**
 * The client part of a `DataTable` with `shortened`: it only holds whether the list is short, so the table and its cells
 * stay on the server and the list stays open through a refresh. Opening moves the focus to the first row that appeared.
 */
export function MoreRows({ more, children }: MoreRowsProps) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  function toggle() {
    flushSync(() => setOpen(!open));
    // The rows above the button went away, so it may have left the window.
    if (open) button.current?.scrollIntoView({ block: "nearest" });
    else list.current?.querySelector<HTMLElement>("[data-first-more]")?.focus();
  }

  return (
    <div ref={list} data-shortened={open ? undefined : ""} className="group/more-rows">
      {children}
      {/* While short, the last row in view still has its own line. */}
      <div className="border-t p-2 group-data-shortened/more-rows:border-t-0 print:hidden">
        <Button ref={button} variant="ghost" onClick={toggle} className="w-full">
          {open ? "Show fewer" : more}
        </Button>
      </div>
    </div>
  );
}
