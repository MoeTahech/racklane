import type { ReactNode } from "react";
import { DisplayTitle } from "@/components/display-title";
import { LogoMark } from "@/components/layout/logo-mark";
import { StatusBadge } from "@/components/status-badge";
import { lengthText, type PlanView } from "@/lib/memberships-ui/plan-builder";
import { formatDollars } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CountingPrice } from "./counting-price";

/** The pass's dark card with its red glow. */
export function PassSurface({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-landing-foreground/12 bg-origin-border bg-[radial-gradient(130%_90%_at_100%_0,var(--landing-pass-1),var(--landing-pass-2)_34%,var(--landing-pass-3)_68%,var(--header))] px-5 pt-4.5 pb-5 text-landing-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** One line of a pass's `<dl>`. */
export function PassRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2.5 leading-6">
      <dt className="text-sm/6 text-landing-muted">{label}</dt>
      <dd className="text-right text-[15px] font-semibold">{children}</dd>
    </div>
  );
}

function totalText({ choice, totalCents }: PlanView): string {
  const total = formatDollars(totalCents);
  return choice.months === 1 ? `${total} each month` : `${total} for ${lengthText(choice.months)}`;
}

/**
 * The membership pass for the shown plan. Without `view` it has the same size and no values. `action` is
 * the account button, a server component, so the client builder gets it as a prop. `chosen` says that the
 * visitor chose this plan, so its price counts up.
 */
export function PlanPass({ view, action, chosen = false }: { view?: PlanView; action: ReactNode; chosen?: boolean }) {
  return (
    <PassSurface className="grid gap-3.5 max-md:mx-auto max-md:w-full max-md:max-w-95">
      <div className="flex min-h-7 items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.25">
          <LogoMark className="h-5.5" />
          {view ? (
            <DisplayTitle as="span" size="pass">
              {view.title}
            </DisplayTitle>
          ) : null}
        </div>
        {view ? <StatusBadge tone="active">{lengthText(view.choice.months)}</StatusBadge> : null}
      </div>
      {/* As high as the `xl` price, also while it is empty or shows the smaller size. */}
      <p className="relative mt-1.5 flex min-h-[calc(.85*clamp(84px,9vw,118px))] flex-wrap content-end items-baseline gap-x-2">
        {view ? (
          <>
            <CountingPrice cents={view.monthlyCents} counts={chosen} /> <span>a month</span>
          </>
        ) : null}
      </p>
      <dl className="grid gap-2 border-t border-landing-foreground/22 pt-3.5">
        <PassRow label="You pay">{view ? totalText(view) : null}</PassRow>
        <PassRow label="Classes">
          {view ? (view.choice.classAccess === "UNLIMITED" ? "Unlimited" : "Not included") : null}
        </PassRow>
        <PassRow label="Freeze">
          {view ? (view.freezeDaysPerYear > 0 ? `Up to ${view.freezeDaysPerYear} days a year` : "Not included") : null}
        </PassRow>
      </dl>
      <div className="mt-1">{action}</div>
    </PassSurface>
  );
}
