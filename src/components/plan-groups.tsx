import { CardTitle } from "@/components/ui/card";
import type { PlanGroup, PlanOption } from "@/lib/memberships-ui/plan-builder";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

function Option({ option: { label, description, priceCents, currency, monthlyCents, yours } }: { option: PlanOption }) {
  return (
    <li
      className={cn(
        "flex min-h-11.5 items-center justify-between gap-2.5 rounded-lg border border-transparent bg-card px-2.5 py-1 leading-tight",
        yours && "border-primary",
      )}
    >
      <div className="min-w-0 wrap-anywhere">
        <p>{label}</p>
        {yours ? <p className="text-sm font-semibold text-link">Your plan</p> : null}
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="shrink-0 text-right">
        <p className="font-semibold">{formatMoney(priceCents, currency)}</p>
        {monthlyCents === null ? null : <p className="text-sm text-muted-foreground">{formatMoney(monthlyCents, currency)} a month</p>}
      </div>
    </li>
  );
}

/** As many columns as groups where there is room, two in between for four of them. */
const COLUMNS: Readonly<Record<number, string>> = {
  2: "@xl/plan-groups:grid-cols-2",
  3: "@2xl/plan-groups:grid-cols-3",
  4: "@xl/plan-groups:grid-cols-2 @4xl/plan-groups:grid-cols-4",
};

/** The front desk's plans by what they give (`planGroups`), a box per plan with its price. Titles are level 3. */
export function PlanGroups({ groups }: { groups: readonly PlanGroup[] }) {
  return (
    <div className="@container/plan-groups">
      <div className={cn("grid gap-3", COLUMNS[groups.length])}>
        {groups.map(({ kind, title, detail, options }) => (
          <section key={kind} className="flex flex-col gap-2.5 rounded-[0.875rem] bg-panel px-1.5 pt-3.5 pb-1.5 text-[0.9375rem]">
            <div className="px-2.5">
              <CardTitle role="heading" aria-level={3} className="text-xl leading-tight">
                {title}
              </CardTitle>
              {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
            </div>
            <ul className="flex flex-col gap-1">
              {options.map((option) => (
                <Option key={option.id} option={option} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
