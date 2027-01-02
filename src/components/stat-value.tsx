import type { ReactNode } from "react";
import { formatDollars } from "@/lib/money";
import { cn } from "@/lib/utils";

const VALUE_SIZES = {
  default: "text-4xl lg:text-[2.875rem] compact:lg:text-[2.5rem]",
  pass: "text-[5.25rem] leading-[.78] md:text-[5.75rem]",
  "pass-words": "text-[3.25rem] leading-[.85] md:text-[4rem]",
  "pass-unit": "text-[1.5625rem] leading-[.95]",
  tile: "text-[1.375rem] leading-none",
  xl: "text-[clamp(84px,9vw,118px)] leading-[.85] tabular-nums",
  "xl-long": "text-[clamp(50px,15.5vw,58px)] leading-[.85] tabular-nums md:text-[clamp(58px,6.4vw,92px)]",
  strip: "text-[clamp(56px,7vw,92px)] leading-[.85] tabular-nums",
  "strip-long": "text-[clamp(40px,5vw,66px)] leading-[.85] tabular-nums",
  card: "text-[60px] leading-[.8] tabular-nums md:text-[clamp(64px,7vw,92px)]",
  receipt: "text-[34px] leading-none tabular-nums",
};

const VALUE_TONES = {
  default: "text-foreground",
  inherit: "",
  ice: "text-pass-ice",
};

type StatValueProps = {
  children: ReactNode;
  /** `inherit` takes the colour around it, for the landing page's dark surfaces; `ice` is for a frozen membership's card. */
  tone?: keyof typeof VALUE_TONES;
  /**
   * `pass` is the days left on the membership card, `pass-words` a word or a date in their place, `pass-unit` the words
   * beside the days. `tile` is the day on a small calendar page (`DateTiles`). `xl` and
   * `strip` are the landing page's prices, `-long` the same for prices such as $127.50; `card` and `receipt` are
   * the figures on its example cards.
   */
  size?: keyof typeof VALUE_SIZES;
  className?: string;
};

/** A figure in the display font (`display-figure`: not a heading, so it keeps its case). */
export function StatValue({ children, tone = "default", size = "default", className }: StatValueProps) {
  return (
    <span className={cn("display-figure", VALUE_SIZES[size], VALUE_TONES[tone], className)}>{children}</span>
  );
}

/** The longest price that fits at full size: "$127". Cents or thousands need the smaller one. */
const FULL_SIZE_LENGTH = 4;

type PriceValueProps = { cents: number; shownCents?: number; size: "xl" | "strip" };

/**
 * A large US dollar price on the landing page, with a small raised dollar sign: brand orange on the pass,
 * the text's own colour on the Day Pass strip, whose photo is too light for orange. `shownCents` is the figure
 * on the way to `cents`, at the size `cents` has.
 */
export function PriceValue({ cents, shownCents = cents, size }: PriceValueProps) {
  const price = formatDollars(cents);
  const shown = formatDollars(shownCents);
  return (
    <StatValue
      size={price.length > FULL_SIZE_LENGTH ? `${size}-long` : size}
      tone="inherit"
      className="inline-flex items-start whitespace-nowrap"
    >
      <span className={cn("mt-[.04em] mr-[.07em] text-[.5em] leading-none", size === "xl" && "text-primary")}>
        {shown.charAt(0)}
      </span>
      <span>{shown.slice(1)}</span>
    </StatValue>
  );
}
