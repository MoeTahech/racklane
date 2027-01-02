"use client"

import type { ReactElement } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"

/**
 * Shows `label` beside `children` on hover and keyboard focus, until Escape. Only for the eye: the element has the same
 * words as its own name, so the popup is hidden from assistive technology. `disabled` keeps the element as it is.
 */
function Tooltip({
  label,
  disabled = false,
  children,
}: {
  label: string
  disabled?: boolean
  children: ReactElement
}) {
  return (
    <TooltipPrimitive.Root disabled={disabled}>
      <TooltipPrimitive.Trigger delay={150} render={children} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner
          side="right"
          sideOffset={10}
          className="z-50 print:hidden"
        >
          <TooltipPrimitive.Popup
            aria-hidden
            data-slot="tooltip"
            className="rounded-[9px] border border-transparent bg-foreground px-2.75 py-1.75 text-[0.84375rem] leading-tight font-semibold text-background shadow-lg transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0"
          >
            {label}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export { Tooltip }
