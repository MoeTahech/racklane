import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonStyles = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 in-data-admin-area:print:hidden",
  {
    variants: {
      variant: {
        // Filled from where the mouse comes in. `/` and the photo pages keep the plain change of colour.
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover plain-page:hover-fill plain-page:[--hover-fill:var(--primary-lit)] plain-page:hover:bg-primary",
        outline:
          "border-border-strong bg-transparent hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
        // The quiet button, for an action that a list repeats on every row.
        secondary:
          "bg-accent text-accent-foreground hover:bg-foreground/20 aria-expanded:bg-foreground/20",
        ghost:
          "hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        header:
          "text-header-foreground hover:bg-header-foreground/10 aria-expanded:bg-header-foreground/10",
        "landing-outline":
          "border-landing-foreground/55 bg-header/45 text-landing-foreground hover:bg-landing-foreground hover:text-landing",
        // On the membership card's lanes. White around it in focus, since the lanes can be as orange as the ring.
        pass: "bg-header/72 text-foreground hover:bg-header focus-visible:outline-foreground",
        link: "h-auto px-0 text-link underline underline-offset-4 hover:text-link-hover",
        // A link among a form's fields, flush with their edge. It keeps the button's height, for a finger.
        "quiet-link": "text-link underline-offset-4 hover:text-link-hover hover:underline",
      },
      size: {
        default:
          "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3 pointer-coarse:h-11 compact-row:pointer-fine:h-8.5 compact-row:pointer-fine:px-3.5",
        sm: "h-8 gap-1 px-3 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5 pointer-coarse:h-10",
        lg: "h-11 gap-2 px-5 text-base has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xl: "h-13.5 gap-2.5 px-5 text-[17px] max-[25rem]:px-4 md:px-6.5 [&_svg:not([class*='size-'])]:size-4.5 pointer-coarse:h-13.5",
        icon: "size-10 pointer-coarse:size-11 compact-row:pointer-fine:size-8.5",
        "icon-sm": "size-8 pointer-coarse:size-10",
        // For one that gives a finger more room itself.
        "icon-xs": "size-7.5 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    // After the sizes, whose padding and text size these replace.
    compoundVariants: [{ variant: "quiet-link", class: "px-0 text-[0.9375rem]" }],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Button classes with conflicts merged, so a variant's border colour wins over the base transparent one. */
function buttonVariants(props?: Parameters<typeof buttonStyles>[0]) {
  return cn(buttonStyles(props))
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonStyles>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonStyles({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
