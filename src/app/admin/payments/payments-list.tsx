import Link from "next/link";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { InputField, SelectField } from "@/components/form-field";
import { HighlightedText } from "@/components/highlighted-text";
import { ListToolbar } from "@/components/list-toolbar";
import { NoMatches } from "@/components/no-matches";
import { PageParts } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { PaymentAmountCell, PaymentNotes } from "@/components/payment-cells";
import { PrintOnly } from "@/components/print-only";
import { ReceiptLink } from "@/components/receipt-link";
import { SearchForm } from "@/components/search-form";
import { PaymentStatusBadge, paymentStatusLabel } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { requirePageUser } from "@/lib/auth/session";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { formatDay, paymentRangeText, receiptLinkContext } from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS, PAYMENT_RANGE_LABELS } from "@/lib/memberships-ui/labels";
import { formatMoney } from "@/lib/money";
import {
  listPayments,
  parseListPage,
  PAYMENT_METHODS,
  PAYMENT_RANGES,
  PAYMENT_STATUSES,
  type AdminPaymentListItem,
  type PaymentListFilters,
  type PaymentRange,
} from "@/lib/services/memberships/queries";
import { hasReceipt } from "@/lib/services/memberships/rules";
import { formatLocal, formatLocalTime } from "@/lib/time";
import { PaymentTotalsSummary } from "./payment-totals";

type SearchParams = PageProps<"/admin/payments">["searchParams"];

const PATH = "/admin/payments";

/** The filters as search params: the default range is left out, and only typed dates are named. */
function filterParams({ range, method, status, from, to }: PaymentListFilters) {
  return {
    range: range === "week" ? null : range,
    from: range === "dates" ? from : null,
    to: range === "dates" ? to : null,
    method,
    status,
  };
}

/** The search and the filters as search params. */
function listParams(filters: PaymentListFilters) {
  return { q: filters.query, ...filterParams(filters) };
}

/** A range's address, keeping the search, the method and the status. "Choose dates" starts from the days on screen. */
function rangeHref(filters: PaymentListFilters, range: PaymentRange): string {
  return listHref(PATH, listParams({ ...filters, range }));
}

/** The chosen dates, method and status on paper, where the fields and selects aren't printed. */
function PrintedFilters({ filters }: { filters: PaymentListFilters }) {
  const chosen = [
    filters.range === "dates" && paymentRangeText(filters),
    filters.method && `Method: ${PAYMENT_METHOD_LABELS[filters.method]}`,
    filters.status && `Status: ${paymentStatusLabel(filters.status)}`,
  ].filter(Boolean);
  return chosen.length > 0 ? <PrintOnly>{chosen.join(", ")}</PrintOnly> : null;
}

/** The method, the status and, once chosen, the dates: a GET form, so it needs its button without JavaScript. */
function FilterForm({ filters }: { filters: PaymentListFilters }) {
  const { range } = filterParams(filters);
  return (
    <form
      role="search"
      aria-label="Filter payments"
      className="grid grid-cols-2 items-end gap-2.5 sm:flex sm:flex-wrap print:hidden"
    >
      {filters.query ? <input type="hidden" name="q" value={filters.query} /> : null}
      {range ? <input type="hidden" name="range" value={range} /> : null}
      {filters.range === "dates" ? (
        <>
          <div className="sm:w-44">
            <InputField id="filter-from" name="from" type="date" label="From" defaultValue={filters.from ?? ""} />
          </div>
          <div className="sm:w-44">
            <InputField id="filter-to" name="to" type="date" label="To" defaultValue={filters.to ?? ""} />
          </div>
        </>
      ) : null}
      <div className="sm:w-44">
        <SelectField id="filter-method" name="method" label="Method" defaultValue={filters.method ?? ""} className="w-full">
          <NativeSelectOption value="">All methods</NativeSelectOption>
          {PAYMENT_METHODS.map((method) => (
            <NativeSelectOption key={method} value={method}>
              {PAYMENT_METHOD_LABELS[method]}
            </NativeSelectOption>
          ))}
        </SelectField>
      </div>
      <div className="sm:w-44">
        <SelectField id="filter-status" name="status" label="Status" defaultValue={filters.status ?? ""} className="w-full">
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          {PAYMENT_STATUSES.map((status) => (
            <NativeSelectOption key={status} value={status}>
              {paymentStatusLabel(status)}
            </NativeSelectOption>
          ))}
        </SelectField>
      </div>
      <div className="col-span-full flex gap-2">
        <Button type="submit" variant="outline">
          Apply
        </Button>
        {filters.method || filters.status ? (
          <Link href={listHref(PATH, listParams({ ...filters, method: null, status: null }))} className={buttonVariants({ variant: "ghost" })}>
            Clear
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** The payment in the wrapping column. In a narrow table and on phones it also says what the other columns would. */
function PaymentCell({ payment, query, timeZone }: { payment: AdminPaymentListItem; query: string; timeZone: string }) {
  const { member, membershipId, planName } = payment;
  return (
    // The gap keeps the two links 24 px apart, middle to middle.
    <div className="flex flex-col gap-1.5">
      <p className="font-semibold">
        <TextLink href={`/admin/members/${member.id}`} className="font-semibold text-foreground no-underline hover:underline">
          <HighlightedText text={member.name} query={query} />
        </TextLink>
        <span className="@2xl/data-table:hidden">, {formatMoney(payment.amountCents, payment.currency)}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        {membershipId ? (
          <TextLink href={`/admin/memberships/${membershipId}`} className="text-muted-foreground hover:text-foreground">
            {planName ?? "Membership"}
          </TextLink>
        ) : (
          (planName ?? "No plan")
        )}
      </p>
      <div>
        <p className="text-sm text-muted-foreground @4xl/data-table:hidden">
          {PAYMENT_METHOD_LABELS[payment.method]}
          <span className="@2xl/data-table:hidden">, {payment.paidAt ? formatLocal(payment.paidAt, timeZone) : "not paid"}</span>
        </p>
        {payment.amountRefundedCents > 0 ? (
          <p className="text-sm text-muted-foreground @2xl/data-table:hidden">
            {formatMoney(payment.amountRefundedCents, payment.currency)} back
          </p>
        ) : null}
        <PaymentNotes payment={payment} />
      </div>
    </div>
  );
}

/** In place of the payments when a search found none: the dates are the likeliest reason, so the way on is all of them. */
function NoPaymentsBy({ filters }: { filters: PaymentListFilters }) {
  if (filters.range === "all") {
    return (
      <NoMatches before="No payments by" query={filters.query} link={{ href: listHref(PATH, filterParams(filters)), label: "Show everyone" }} />
    );
  }
  return (
    <NoMatches
      before="No payments by"
      query={filters.query}
      after=" in these dates"
      link={{ href: rangeHref(filters, "all"), label: "Look in all dates" }}
    />
  );
}

/** The payments of a range of days, by member, method and status, with what was kept and paging that keeps the filters. */
export async function PaymentsList({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const rawFilters = singleParams(raw, ["q", "range", "from", "to", "method", "status"]);
  await requirePageUser(listHref(PATH, rawFilters, parseListPage(raw.page)), "ADMIN");
  const { payments, total, page, pageCount, totals, filters, timeZone } = await listPayments({ ...rawFilters, page: raw.page });
  const { query } = filters;
  const rangeText = paymentRangeText(filters);
  const chips = PAYMENT_RANGES.map((range) => ({
    id: range,
    label: PAYMENT_RANGE_LABELS[range],
    href: rangeHref(filters, range),
    current: range === filters.range,
  }));

  return (
    <PageParts>
      <ListToolbar
        search={
          <SearchForm
            label="Search payments by member"
            path={PATH}
            query={query}
            keep={filterParams(filters)}
            found={foundText(total, "payment", "payments")}
          />
        }
      >
        <FilterChips label="Filter by days" chips={chips} />
      </ListToolbar>
      <FilterForm filters={filters} />
      <PrintedFilters filters={filters} />
      <PaymentTotalsSummary totals={totals} rangeText={rangeText} />

      {query && total === 0 ? (
        <NoPaymentsBy filters={filters} />
      ) : payments.length === 0 ? (
        <EmptyState title="No payments found" description={`${rangeText}. Try other days, or another method or status.`} />
      ) : (
        <DataTable
          label="Payments"
          look="rows"
          rows={payments}
          rowKey={(payment) => payment.id}
          columns={[
            {
              id: "date",
              header: "Date",
              stacked: "hidden",
              cell: ({ paidAt }) =>
                paidAt ? (
                  <>
                    <p>{formatDay(paidAt, timeZone)}</p>
                    <p className="text-sm text-muted-foreground">{formatLocalTime(paidAt, timeZone)}</p>
                  </>
                ) : (
                  "Not paid"
                ),
            },
            { id: "member", header: "Member", grow: true, cell: (payment) => <PaymentCell payment={payment} query={query} timeZone={timeZone} /> },
            { id: "method", header: "Method", wideOnly: true, cell: (payment) => PAYMENT_METHOD_LABELS[payment.method] },
            { id: "status", header: "Status", stacked: "end", cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
            { id: "amount", header: "Amount", align: "end", stacked: "hidden", cell: (payment) => <PaymentAmountCell payment={payment} /> },
            {
              id: "receipt",
              header: "Receipt",
              hideHeader: true,
              cell: (payment) =>
                hasReceipt(payment) ? (
                  <ReceiptLink paymentId={payment.id} context={receiptLinkContext(payment, timeZone, payment.member.name)} />
                ) : null,
            },
          ]}
        />
      )}

      <Pagination page={page} pageCount={pageCount} hrefFor={(target) => listHref(PATH, listParams(filters), target)} />
    </PageParts>
  );
}
