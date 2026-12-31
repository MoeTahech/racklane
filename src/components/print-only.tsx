import type { ReactNode } from "react";

/** Says on paper what a control shows on the screen, since fields, selects and buttons aren't printed in the admin area. */
export function PrintOnly({ children }: { children: ReactNode }) {
  return <p className="hidden text-sm text-foreground print:block">{children}</p>;
}
