"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clickedRow, rowClickAction } from "@/lib/row-click";

const elementAt = ({ target }: MouseEvent) => (target instanceof Element ? target : null);

/** Whether any of the row's text is selected. */
function hasSelection(row: Element): boolean {
  const selection = window.getSelection();
  return selection !== null && !selection.isCollapsed && selection.containsNode(row, true);
}

/**
 * The client part of a `DataTable` with `rowLinks`: a click anywhere in a row goes where the link with `data-row-link` in it
 * does. It is for the mouse only and adds nothing for the keyboard and screen readers, which have that link. So it listens on
 * the document: some screen readers call everything in an element with a click listener "clickable".
 */
export function RowLinks({ className, children }: { className?: string; children: ReactNode }) {
  const table = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let pressedOn: Element | null = null;

    function press(event: MouseEvent) {
      pressedOn = elementAt(event);
    }

    function click(event: MouseEvent) {
      const row = clickedRow(pressedOn, elementAt(event));
      pressedOn = null;
      if (!row || !table.current?.contains(row)) return;
      const link = row.querySelector<HTMLAnchorElement>("a[data-row-link]");
      if (!link) return;
      const action = rowClickAction(event, hasSelection(row));
      if (action === "new-tab") window.open(link.href, "_blank", "noopener");
      // The link's own click, so the page opens as it does from there.
      else if (action === "open") link.click();
    }

    // In the capture phase, which nothing on the page can stop.
    document.addEventListener("mousedown", press, true);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("mousedown", press, true);
      document.removeEventListener("click", click);
    };
  }, []);

  return (
    <div ref={table} className={className}>
      {children}
    </div>
  );
}
