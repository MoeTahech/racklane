import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const SIZES = {
  hero: "text-[min(14.3vw,92px)] leading-[.88] md:text-[clamp(52px,min(10.4vw,21svh),156px)]",
  ending: "text-[clamp(58px,9.4vw,136px)] leading-[.93] text-balance",
  section: "text-[clamp(40px,5.4vw,76px)] leading-[.93] text-balance",
  item: "text-[clamp(25px,2.8vw,34px)] leading-[.93]",
  panel: "text-[34px] leading-[.95] md:text-[clamp(16px,1.9vw,26px)]",
  "panel-open": "text-[34px] leading-[.95] md:text-[clamp(32px,min(3.2vw,6.4svh),46px)]",
  /** Smaller in the pinned story's closed steps. The variant reads the page, so it is right before the script runs. */
  step: "text-[min(9vw,34px)] leading-[.93] md:text-[clamp(31px,3.4vw,47px)] md:pinned-closed:text-[clamp(25px,2.9vw,40px)]",
  strip: "text-[clamp(32px,3.8vw,54px)] leading-[.93]",
  pass: "text-[25px] leading-none",
  seat: "text-[21px] leading-none",
};

type DisplayTitleProps = {
  /**
   * The element, chosen for the page's outline. It never follows from `size`. A `span` must be a block or
   * sit in a flex or grid container: `will-change` does nothing on an inline element.
   */
  as: "h1" | "h2" | "h3" | "span";
  size: keyof typeof SIZES;
  id?: string;
  /** For layout only. Another text size is a new entry in `SIZES`. */
  className?: string;
  children: ReactNode;
};

/** A landing page title in the display font. It takes the text colour around it. */
export function DisplayTitle({ as: Tag, size, id, className, children }: DisplayTitleProps) {
  // `will-change-transform`: its own layer, so Windows draws plain greyscale edges, not ClearType's coloured ones.
  // Forced colours put a solid background behind every line of text: at the tight line heights it covers what follows.
  return (
    <Tag
      id={id}
      className={cn(
        "display-heading tracking-[.005em] will-change-transform forced-colors:leading-[1.2]",
        SIZES[size],
        className,
      )}
    >
      {children}
    </Tag>
  );
}
