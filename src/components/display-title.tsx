import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const SIZES = {
  hero: "text-[min(14.9vw,92px)] leading-[.88] md:text-[clamp(52px,min(10.4vw,21svh),156px)]",
  ending: "text-[clamp(58px,9.4vw,136px)] leading-[.93] text-balance",
  section: "text-[clamp(40px,5.4vw,76px)] leading-[.93] text-balance",
  item: "text-[clamp(25px,2.8vw,34px)] leading-[.93]",
};

type DisplayTitleProps = {
  /** The element, chosen for the page's outline. It never follows from `size`. */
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
  return (
    <Tag id={id} className={cn("display-heading tracking-[.005em] will-change-transform", SIZES[size], className)}>
      {children}
    </Tag>
  );
}
