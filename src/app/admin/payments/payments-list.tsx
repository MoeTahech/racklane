import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { FilterChips } from "@/components/filter-chips";
import { FilterSelect } from "@/components/filter-select";
import { InputField } from "@/components/form-field";
import { HighlightedText } from "@/components/highlighted-text";
import { ListLink } from "@/components/list-link";
import { ListPages } from "@/components/list-pages";
import { ListToolbar } from "@/components/list-toolbar";
import { NoMatches } from "@/components/no-matches";
import { ListWithPanel, PageParts } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { PaymentAmountCell } from "@/components/payment-cells";
import { PrintOnly } from "@/components/print-only";
import { ReceiptLink } from "@/components/receipt-link";
import { SearchForm } from "@/components/search-form";
import { PaymentStatusBadge, paymentStatusLabel } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import type { PaymentMethod } from "@/generated/prisma/client";
import { requirePageUser } from "@/lib/auth/session";
import { shortName } from "@/lib/display-name";
import { foundText } from "@/lib/found-text";
import { listHref, singleParams } from "@/lib/list-href";
import { noPaymentsText, paidAtText, paymentRangeText, receiptLinkContext } from "@/lib/memberships-ui/display";
import { PAYMENT_METHOD_LABELS, PAYMENT_RANGE_LABELS } from "@/lib/memberships-ui/labels";
import {
  LIST_PAGE_SIZE,
  listPayments,
  parseListPage,
  PAYMENT_RANGES,
  PAYMENT_STATUSES,
  type AdminPaymentListItem,
  type PaymentListFilters,
  type PaymentRange,
} from "@/lib/services/memberships/queries";
import { hasReceipt } from "@/lib/services/memberships/rules";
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

/** The address of the list with some filters changed and the others kept, from page 1. */
function hrefWith(filters: PaymentListFilters, changed: Partial<PaymentListFilters>): string {
  return listHref(PATH, listParams({ ...filters, ...changed }));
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

/** The days and the status, in one row beside the search. "Choose dates" starts from the days on screen. */
function Filters({ filters }: { filters: PaymentListFilters }) {
  const chips = PAYMENT_RANGES.map((range: PaymentRange) => ({
    id: range,
    label: PAYMENT_RANGE_LABELS[range],
    href: hrefWith(filters, { range }),
    current: range === filters.range,
  }));
  const statuses = [
    { id: "", label: "All statuses", href: hrefWith(filters, { status: null }) },
    ...PAYMENT_STATUSES.map((status) => ({ id: status, label: paymentStatusLabel(status), href: hrefWith(filters, { status }) })),
  ];
  return (
    <FilterChips
      label="Filter by days"
      chips={chips}
      after={<FilterSelect label="Status" value={filters.status ?? ""} options={statuses} />}
    />
  );
}

/** The two dates once "Choose dates" is on: a GET form with its button, since half a typed date is no date yet. */
function DatesForm({ filters }: { filters: PaymentListFilters }) {
  if (filters.range !== "dates") return null;
  const kept = { q: filters.query, range: filters.range, method: filters.method, status: filters.status };
  return (
    <form role="search" aria-label="Choose dates" className="grid grid-cols-2 items-end gap-2.5 sm:flex print:hidden">
      {Object.entries(kept).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <div className="sm:w-44">
        <InputField id="filter-from" name="from" type="date" label="From" defaultValue={filters.from ?? ""} />
      </div>
      <div className="sm:w-44">
        <InputField id="filter-to" name="to" type="date" label="To" defaultValue={filters.to ?? ""} />
      </div>
      <div className="col-span-full">
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </div>
    </form>
  );
}

type CellProps = { payment: AdminPaymentListItem; timeZone: string };

/** Who paid for what. It also says what the columns do that a narrow table and a phone leave out. */
function PaymentCell({ payment, query, timeZone, now }: CellProps & { query: string; now: Date }) {
  const { member, membershipId, planName, method, paidAt, status, reference, recordedByName } = payment;
  return (
    // The gap keeps the two links 24 px apart, middle to middle, and no more, so that seven rows fit in a low window.
    <div className="flex flex-col gap-[0.34rem]">
      <p className="font-semibold">
        <TextLink href={`/admin/members/${member.id}`} className="font-semibold text-foreground no-underline hover:underline">
          <HighlightedText text={member.name} query={query} />
        </TextLink>
      </p>
      <p className="text-sm text-muted-foreground compact:leading-[1.3]">
        {membershipId ? (
          <TextLink href={`/admin/memberships/${membershipId}`} className="font-normal text-muted-foreground hover:text-foreground">
            {planName ?? "Membership"}
          </TextLink>
        ) : (
          (planName ?? "No plan")
        )}
        <span className="@min-[46rem]/data-table:hidden">, {PAYMENT_METHOD_LABELS[method]}</span>
        <span className="@2xl/data-table:hidden">, {paidAt ? paidAtText(paidAt, timeZone, now) : "not paid"}</span>
        {recordedByName ? (
          // Left out on phones and in a table under 50rem, where it would take a third line.
          <span className="hidden @md/data-table:inline @2xl/data-table:@max-[50rem]/data-table:hidden">
            , <span className="whitespace-nowrap">by {shortName(recordedByName)}</span>
          </span>
        ) : null}
        {status === "SUCCEEDED" ? <span className="sr-only @2xl/data-table:hidden">, {paymentStatusLabel(status)}</span> : null}
      </p>
      {reference ? (
        <p className="text-sm text-muted-foreground @min-[46rem]/data-table:hidden compact:leading-[1.3]">Reference: {reference}</p>
      ) : null}
      {status === "SUCCEEDED" ? null : (
        <div className="@2xl/data-table:hidden">
          <PaymentStatusBadge status={status} />
        </div>
      )}
    </div>
  );
}

function MethodCell({ payment: { method, reference } }: { payment: AdminPaymentListItem }) {
  return (
    <>
      <p>{PAYMENT_METHOD_LABELS[method]}</p>
      {reference ? (
        <p className="w-max max-w-32 text-sm wrap-anywhere whitespace-normal text-muted-foreground">
          <span className="sr-only">Reference: </span>
          {reference}
        </p>
      ) : null}
    </>
  );
}

function PaymentReceipt({ payment, timeZone }: CellProps) {
  if (!hasReceipt(payment)) return null;
  return <ReceiptLink paymentId={payment.id} context={receiptLinkContext(payment, timeZone, payment.member.name)} />;
}

/**
 * In place of the payments when the chosen method has none. The panel can still show what the other methods kept, so this
 * names every filter that is on, and the way on lets only the method go.
 */
function NoPaymentsOfMethod({ filters, method }: { filters: PaymentListFilters; method: PaymentMethod }) {
  const { status, query } = filters;
  return (
    <div className="wrap-anywhere">
      <EmptyState
        title={noPaymentsText({ method, status: status && paymentStatusLabel(status), query })}
        description={paymentRangeText(filters)}
        action={<ListLink href={hrefWith(filters, { method: null })}>Show all methods</ListLink>}
      />
    </div>
  );
}

/** In place of the payments when a search found none: the dates are the likeliest reason, so the way on is all of them. */
function NoPaymentsBy({ filters }: { filters: PaymentListFilters }) {
  if (filters.range === "all") {
    return <NoMatches before="No payments by" query={filters.query} link={{ href: hrefWith(filters, { query: "" }), label: "Show everyone" }} />;
  }
  return (
    <NoMatches
      before="No payments by"
      query={filters.query}
      after=" in these dates"
      link={{ href: hrefWith(filters, { range: "all" }), label: "Look in all dates" }}
    />
  );
}

/** What the page shows, loaded once for `PaymentsList` and `PaymentsPages`, after the admin check. */
export async function loadPaymentsList(searchParams: SearchParams) {
  const raw = await searchParams;
  const rawFilters = singleParams(raw, ["q", "range", "from", "to", "method", "status"]);
  await requirePageUser(listHref(PATH, rawFilters, parseListPage(raw.page)), "ADMIN");
  const { total, page, pageCount, filters, ...rest } = await listPayments({ ...rawFilters, page: raw.page });
  const hrefFor = (target: number) => listHref(PATH, listParams(filters), target);
  return { ...rest, filters, pages: { page, pageCount, pageSize: LIST_PAGE_SIZE, total, hrefFor } };
}

type ListProps = { list: ReturnType<typeof loadPaymentsList> };

export async function PaymentsPages({ list }: ListProps) {
  return <ListPages {...(await list).pages} />;
}

/**
 * The payments of a range of days, by member, status and method, with paging that keeps the filters. The panel says what
 * they kept by every method, whichever one the list shows.
 */
export async function PaymentsList({ list }: ListProps) {
  const { payments, pages, totals, notCounted, filters, timeZone, now } = await list;
  const { total } = pages;
  const { query } = filters;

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
        <Filters filters={filters} />
      </ListToolbar>
      <DatesForm filters={filters} />
      <PrintedFilters filters={filters} />

      <ListWithPanel
        label="List of payments"
        // Two currencies can be higher than the window, and the end of the panel would then be out of reach.
        sticky={totals.length === 1}
        panel={
          <PaymentTotalsSummary
            totals={totals}
            notCounted={notCounted}
            filters={filters}
            timeZone={timeZone}
            now={now}
            hrefFor={(method) => hrefWith(filters, { method })}
          />
        }
      >
        {filters.method && total === 0 ? (
          <NoPaymentsOfMethod filters={filters} method={filters.method} />
        ) : query && total === 0 ? (
          <NoPaymentsBy filters={filters} />
        ) : payments.length === 0 ? (
          <EmptyState title="No payments found" description={`${paymentRangeText(filters)}. Try other days, or another method or status.`} />
        ) : (
          <DataTable
            label="Payments"
            look="rows"
            rows={payments}
            rowKey={(payment) => payment.id}
            columns={[
              {
                id: "paid",
                header: "Paid",
                stacked: "hidden",
                cell: ({ paidAt }) => <span className="text-muted-foreground tabular-nums">{paidAt ? paidAtText(paidAt, timeZone, now) : "Not paid"}</span>,
              },
              {
                id: "member",
                header: "Member",
                grow: true,
                cell: (payment) => <PaymentCell payment={payment} query={query} timeZone={timeZone} now={now} />,
              },
              { id: "method", header: "Method", wideOnly: "46rem", cell: (payment) => <MethodCell payment={payment} /> },
              { id: "status", header: "Status", stacked: "hidden", cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
              {
                id: "amount",
                header: "Amount",
                align: "end",
                stacked: "end",
                cell: (payment) => (
                  <div className="flex flex-col gap-1.5 text-right">
                    <PaymentAmountCell payment={payment} />
                    <div className="@2xl/data-table:hidden">
                      <PaymentReceipt payment={payment} timeZone={timeZone} />
                    </div>
                  </div>
                ),
              },
              {
                id: "receipt",
                header: "Receipt",
                hideHeader: true,
                stacked: "hidden",
                cell: (payment) => <PaymentReceipt payment={payment} timeZone={timeZone} />,
              },
            ]}
          />
        )}

        <Pagination {...pages} />
      </ListWithPanel>
    </PageParts>
  );
}
