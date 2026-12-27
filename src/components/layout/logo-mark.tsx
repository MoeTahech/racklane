import { cn } from "@/lib/utils";

type LogoMarkProps = {
  /** Names the mark where no text next to it does; without it the mark is decorative. */
  label?: string;
  /** Overrides the height; the width follows. */
  className?: string;
};

/**
 * The logo mark. The lane and the dumbbell take the surrounding text colour; in forced colours the
 * whole mark does (`data-slot="logo-mark"` in `globals.css`). The app icons use a simpler dumbbell.
 */
export function LogoMark({ label, className }: LogoMarkProps) {
  const accessibility = label ? ({ role: "img", "aria-label": label } as const) : ({ "aria-hidden": true } as const);
  return (
    <svg
      viewBox="314 291 453 415"
      data-slot="logo-mark"
      focusable="false"
      className={cn("h-7 w-auto shrink-0", className)}
      {...accessibility}
    >
      <path
        className="fill-primary"
        d="M314 291H585C672 291 737 356 737 436C737 492 704 537 656 556L767 706H699L607 583C595 567 578 547 555 520H585C642 520 679 484 679 434C679 384 642 347 585 347H370Q362 347 356 340Z"
      />
      <path
        fill="currentColor"
        d="M463 520H512C530 520 542 527 552 541L676 706H607L510 573C500 560 483 541 463 520Z"
      />
      <path className="fill-primary" d="M357 520H415V706H357Z" />
      <g fill="currentColor">
        <rect x="343" y="398" width="32" height="83" rx="8" />
        <rect x="385" y="382" width="37" height="116" rx="8" />
        <rect x="413" y="426" width="145" height="28" rx="0" />
        <rect x="549" y="382" width="37" height="116" rx="8" />
        <rect x="596" y="398" width="32" height="83" rx="8" />
      </g>
    </svg>
  );
}
