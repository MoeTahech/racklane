import Link from "next/link";
import type { PaymentMethod } from "@/generated/prisma/client";
import { countText } from "@/lib/found-text";
import { PAYMENT_METHOD_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import type { MethodTotals, PaymentTotals } from "@/lib/services/memberships/queries";
import { cn } from "@/lib/utils";
import { StatValue } from "./stat-value";
import { TextLink } from "./text-link";

/** A colour belongs to the method, never to how much it kept. */
const METHOD_COLORS: Readonly<Record<PaymentMethod, string>> = {
  CASH: "bg-method-cash",
  WHISH: "bg-method-whish",
  OMT: "bg-method-omt",
  BANK_TRANSFER: "bg-method-bank",
  STRIPE: "bg-method-card",
  OTHER: "bg-method-other",
};

type PaymentsPanelProps = {
  totals: readonly PaymentTotals[];
  /** Which days the amounts are of, when nothing around the panel says so. */
  title?: string;
  /** The line under a currency's amount, e.g. "kept from 14 payments". */
  lineFor?: (totals: PaymentTotals) => string | null;
  /** What the amounts leave out, below the boxes. */
  note?: string | null;
  /** The method whose payments the list shows. */
  chosen?: PaymentMethod | null;
  /** Where a method's box leads; `null` lets the chosen one go. */
  hrefFor: (method: PaymentMethod | null) => string;
  /** The way to all of the payments, beside the amount. */
  more?: { href: string; label: string };
  /** Puts the boxes in two columns where the panel is wide enough. */
  twoColumns?: boolean;
};

/** One part per method that kept something. Decoration: the boxes below say the same in words. */
function MethodBar({ methods, chosen }: { methods: readonly MethodTotals[]; chosen: PaymentMethod | null }) {
  const parts = methods.filter(({ netCents }) => netCents > 0);
  if (parts.length === 0) return null;
  return (
    <div data-slot="method-bar" aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full print:hidden">
      {parts.map(({ method, netCents }) => (
        <span
          key={method}
          className={cn(
            "min-w-1 basis-0 transition-opacity forced-color-adjust-none",
            METHOD_COLORS[method],
            chosen && chosen !== method && "opacity-30",
          )}
          style={{ flexGrow: netCents }}
        />
      ))}
    </div>
  );
}

/** A method as a link to its payments. The transparent border draws the box in forced colours, where the fill is dropped. */
function MethodBox({ totals, currency, chosen, href, twoColumns }: { totals: MethodTotals; currency: string; chosen: boolean; href: string; twoColumns: boolean }) {
  const { method, netCents, count, share } = totals;
  const payments = countText(count, "payment", "payments");
  return (
    <Link
      href={href}
      data-slot="method-box"
      aria-current={chosen ? "true" : undefined}
      className="grid min-h-11.5 grid-cols-[0.625rem_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-[10px] border-[1.5px] border-transparent bg-card px-2.5 py-0.75 text-[0.9375rem] leading-tight transition-colors hover:bg-background aria-[current=true]:border-primary print:break-inside-avoid"
    >
      <span aria-hidden className={cn("size-2.5 rounded-[3px] forced-color-adjust-none print:invisible", METHOD_COLORS[method])} />
      <span>
        <span className="block font-medium">{PAYMENT_METHOD_LABELS[method]}</span>{" "}
        {chosen ? (
          <span className="block text-[0.8125rem] font-semibold text-link">
            Showing<span className="sr-only"> {payments}, choose again to show every method</span>
          </span>
        ) : (
          <span
            className={cn(
              "block text-[0.8125rem] text-muted-foreground",
              // Beside each other on a phone there is only room for the name.
              twoColumns && "@min-[17rem]/payments-panel:@max-sm/payments-panel:sr-only",
            )}
          >
            {payments}
          </span>
        )}
      </span>{" "}
      <span className="text-right tabular-nums">
        <span className="block font-semibold">{formatMoney(netCents, currency)}</span>{" "}
        <span className="block text-[0.8125rem] text-muted-foreground">{share}%</span>
      </span>
    </Link>
  );
}

/**
 * What was kept, per currency: the amount, a bar, and a box per method that leads to its payments. The boxes add up to
 * the amount and their shares to 100, also while one of them is chosen, since that changes the list and not the panel.
 */
export function PaymentsPanel({ totals, title, lineFor, note, chosen = null, hrefFor, more, twoColumns = false }: PaymentsPanelProps) {
  const several = totals.length > 1;
  return (
    <div className="@container/payments-panel plain-page:lit-edge rounded-2xl border border-transparent bg-panel p-1.25 pt-3 print:border-border">
      {title ? <p className="px-2.5 text-[0.9375rem] font-semibold">{title}</p> : null}
      <div className="flex flex-col gap-4">
        {totals.map((entry) => {
          const { currency, netCents, refundedCents, methods } = entry;
          const line = lineFor?.(entry);
          return (
            <div
              key={currency}
              data-slot="currency-totals"
              className={cn(
                "flex flex-col gap-3",
                twoColumns && "@min-[34rem]/payments-panel:grid @min-[34rem]/payments-panel:grid-cols-[minmax(10.5rem,1fr)_2fr]",
              )}
            >
              <div className="px-2.5">
                {several ? <p className="mt-1 text-[0.8125rem] font-semibold text-muted-foreground">{currency.toUpperCase()}</p> : null}
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <p className="wrap-anywhere">
                    <StatValue>{formatMoney(netCents, currency)}</StatValue>
                  </p>
                  {more && entry === totals[0] ? (
                    <TextLink href={more.href} className="text-[0.9375rem] no-underline hover:underline print:hidden">
                      {more.label}
                    </TextLink>
                  ) : null}
                </div>
                {line ? <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{line}</p> : null}
                {refundedCents > 0 ? (
                  <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">After {formatMoney(refundedCents, currency)} went back</p>
                ) : null}
                <MethodBar methods={methods} chosen={chosen} />
              </div>
              {methods.length > 0 ? (
                <ul
                  aria-label={several ? `By method, ${currency.toUpperCase()}` : "By method"}
                  className={cn("grid content-start gap-1", twoColumns && "@min-[17rem]/payments-panel:grid-cols-2")}
                >
                  {methods.map((method) => (
                    <li key={method.method} className={cn(twoColumns && "@min-[17rem]/payments-panel:last:odd:col-span-full")}>
                      <MethodBox
                        totals={method}
                        currency={currency}
                        chosen={method.method === chosen}
                        href={hrefFor(method.method === chosen ? null : method.method)}
                        twoColumns={twoColumns}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
      {note ? <p className="px-2.5 pt-2 pb-1.5 text-[0.8125rem] text-muted-foreground">{note}</p> : null}
    </div>
  );
}
