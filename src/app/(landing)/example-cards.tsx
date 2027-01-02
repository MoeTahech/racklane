import type { CSSProperties, ReactNode } from "react";
import { DisplayTitle } from "@/components/display-title";
import { LogoMark } from "@/components/layout/logo-mark";
import { StatValue } from "@/components/stat-value";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PassRow, PassSurface } from "./plan-pass";

/*
 * The four cards of the membership story. Three of them show one membership, so their dates belong
 * together: 4 Nov to 4 Feb is 93 days, day 32 leaves 61, and a freeze from 10 to 17 Jan moves the last
 * day by 8, to 12 Feb. No date has a year, so none gets old.
 */

type ExampleCardProps = { name: string; tone: "active" | "frozen"; status: string; children: ReactNode };

/**
 * All four have the same size, so in the pinned story one can take another's place: the content is as
 * high as the highest one, the figure with its bars or the receipt. While pinned, the content slides in.
 */
function ExampleCard({ name, tone, status, children }: ExampleCardProps) {
  return (
    <PassSurface className="grid gap-3.5 shadow-[0_34px_70px_-22px] shadow-landing/60">
      <div className="flex items-center justify-between gap-1.5">
        <div className="grid gap-1.5">
          <p className="text-[13px] leading-none text-landing-muted">Example</p>
          <div className="flex items-center gap-2.25">
            <LogoMark className="h-5.5" />
            <DisplayTitle as="span" size="pass">
              {name}
            </DisplayTitle>
          </div>
        </div>
        <Badge variant={`landing-${tone}`}>{status}</Badge>
      </div>
      <div className="grid min-h-[max(126px,calc(.8*clamp(64px,7vw,92px)+70px))] content-center gap-3 pinned:transition-[translate] pinned:duration-600 pinned:ease-[cubic-bezier(.2,.8,.2,1)] pinned-closed:translate-x-6.5 pinned-closed:delay-350 pinned-closed:duration-0">
        {children}
      </div>
    </PassSurface>
  );
}

/** A large figure with what it counts, and a smaller line under that. */
function Figure({ value, label, detail }: { value: string; label: string; detail: string }) {
  return (
    <div className="flex items-end gap-2.5">
      <StatValue size="card" tone="inherit">
        {value}
      </StatValue>{" "}
      <CardLabel label={label} detail={detail} />
    </div>
  );
}

function CardLabel({ label, detail }: { label: string; detail: string }) {
  return (
    <p className="grid text-[17px] leading-tight font-semibold">
      {label} <span className="text-sm leading-tight font-normal text-landing-muted">{detail}</span>
    </p>
  );
}

const BARS = 31;
const USED_BARS = 11;

/** The period as a row of small bars, about three days each. Decorative: the text beside it says the same. */
function PeriodBars({ added = 0 }: { added?: number }) {
  return (
    <div aria-hidden className="flex h-5.5 gap-0.75 px-1">
      {Array.from({ length: BARS + added }, (_, bar) => (
        <span
          key={bar}
          style={{ "--bar": bar } as CSSProperties}
          className={cn(
            "flex-1 skew-x-20 rounded-xs bg-landing-foreground/20",
            "pinned:transition-colors pinned:delay-[calc(var(--bar)*18ms)] pinned:duration-300 pinned-closed:bg-landing-foreground/20 pinned-closed:delay-350 pinned-closed:duration-0",
            bar < USED_BARS && "bg-primary",
            bar >= BARS && "bg-landing-ice",
          )}
        />
      ))}
    </div>
  );
}

export function DaysLeftCard() {
  return (
    <ExampleCard name="Basic" tone="active" status="Active">
      <Figure value="61" label="days left" detail="day 32 of 93" />
      <PeriodBars />
      <dl>
        <PassRow label="Last day">4 Feb</PassRow>
      </dl>
    </ExampleCard>
  );
}

export function FreezeCard() {
  return (
    <ExampleCard name="Basic" tone="frozen" status="Freeze approved">
      <Figure value="+8" label="days added" detail="10 to 17 Jan" />
      <PeriodBars added={3} />
      <dl>
        <PassRow label="New last day">12 Feb</PassRow>
      </dl>
    </ExampleCard>
  );
}

const SEAT = "grid size-[clamp(56px,5.6vw,74px)] shrink-0 place-items-center rounded-full ring-3 ring-header";

export function CouplesCard() {
  return (
    <ExampleCard name="Couples" tone="active" status="Active">
      <div className="flex items-center gap-3">
        <div aria-hidden className="flex">
          <span className={cn(SEAT, "bg-primary text-primary-foreground")}>
            <DisplayTitle as="span" size="seat">
              You
            </DisplayTitle>
          </span>
          <span className={cn(SEAT, "-ml-1.25 bg-landing-foreground text-landing")}>
            <DisplayTitle as="span" size="seat">
              +1
            </DisplayTitle>
          </span>
        </div>
        <CardLabel label="Partner joined" detail="Two accounts" />
      </div>
      <dl>
        <PassRow label="Last day">4 Jan</PassRow>
      </dl>
    </ExampleCard>
  );
}

/** `amount` waits for the visit. Its line is as high as the amount from the start, also without one. */
export function ReceiptCard({ amount }: { amount: ReactNode }) {
  return (
    <ExampleCard name="Receipt" tone="active" status="Paid">
      <div className="grid gap-1 rounded-[14px] bg-landing-paper px-3.5 pt-3 pb-3.25 text-[15px] text-landing-paper-foreground pinned:transition-[clip-path,translate] pinned:duration-800 pinned:ease-[cubic-bezier(.2,.8,.2,1)] pinned:[clip-path:inset(0)] pinned-closed:-translate-y-2.5 pinned-closed:delay-350 pinned-closed:duration-0 pinned-closed:[clip-path:inset(0_0_100%_0)]">
        <div className="mb-1.25 flex min-h-11 items-center justify-between gap-2.5 border-b border-landing-paper-border pb-2.25">
          <p>Basic, 3 months</p>
          {amount}
        </div>
        <p className="text-sm text-landing-paper-muted">Paid in cash, 4 Nov</p>
        <p className="text-sm text-landing-paper-muted">Covers until 4 Feb</p>
      </div>
    </ExampleCard>
  );
}
