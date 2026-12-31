import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/** A status label's shape: larger than the other badges, with a sign in front (`StatusSign`). */
const STATUS =
  "h-7 gap-1.75 rounded-[9px] pr-2.75 pl-1.75 text-sm leading-none font-semibold [&>svg]:size-4! compact:h-6.5 compact:gap-1.5 compact:rounded-lg compact:pr-2.5 compact:pl-1.5 compact:text-[0.84375rem]"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/20 text-destructive focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-link underline-offset-4 hover:underline",
        "status-good": `${STATUS} bg-status-good text-status-good-foreground`,
        "status-ice": `${STATUS} bg-status-ice text-status-ice-foreground`,
        "status-problem": `${STATUS} bg-status-problem text-status-problem-foreground`,
        "status-waiting": `${STATUS} bg-status-waiting text-status-waiting-foreground`,
        "status-over": `${STATUS} bg-status-over text-status-over-foreground`,
        "status-stopped": `${STATUS} bg-status-over text-status-over-foreground`,
        "status-refunded": `${STATUS} bg-status-refunded text-status-refunded-foreground`,
        "landing-active":
          "bg-landing-label-active text-landing-label-active-foreground",
        "landing-frozen":
          "bg-landing-label-frozen text-landing-label-frozen-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
