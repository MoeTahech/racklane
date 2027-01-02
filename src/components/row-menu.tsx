"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/**
 * The round "…" button at the end of a list row, for actions too rare for a button each. `children` are the menu's items
 * (`DropdownMenuItem`, `DropdownMenuLinkItem`). `buttonRef` is for a dialog that an item opens, which gives the focus back
 * to this button (`OpenedFormDialog`).
 */
export function RowMenu({
  label,
  buttonRef,
  children,
}: {
  /** The button's name, with the row's person: "Actions for Maya Haddad". */
  label: string;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button ref={buttonRef} variant="ghost" size="icon" aria-label={label} className="text-muted-foreground" />}>
        <EllipsisVerticalIcon className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
