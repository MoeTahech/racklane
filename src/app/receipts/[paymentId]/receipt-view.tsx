import Link from "next/link";
import { notFound } from "next/navigation";
import { DetailList, type DetailItem } from "@/components/detail-list";
import { PageHeader } from "@/components/page-header";
import { PaymentStatusBadge } from "@/components/status-badge";
import { StatusPanel } from "@/components/status-panel";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/auth/session";
import { receiptLines, receiptNotice } from "@/lib/memberships-ui/display";
import { getPaymentReceipt, type PaymentReceipt } from "@/lib/services/memberships/queries";
import { PrintButton } from "./print-button";

/** Where "back" leads: the payer's own membership page, else the admin page the receipt was opened from. */
function backLink(receipt: PaymentReceipt): { href: string; label: string } {
  if (receipt.viewerIsPayer) return { href: "/account/membership#payments", label: "Back to your membership" };
  if (receipt.membershipId) return { href: `/admin/memberships/${receipt.membershipId}`, label: "Back to the membership" };
  return { href: "/admin/payments", label: "Back to payments" };
}

function receiptItems(receipt: PaymentReceipt): DetailItem[] {
  const [number, ...rest] = receiptLines(receipt, receipt.timeZone).map(([term, value]) => ({ term, value }));
  return [number, { term: "Paid by", value: receipt.payerName }, ...rest];
}

/**
 * A payment's receipt for its payer or an admin, ready to print: the receipt email's lines plus the
 * gym and the payer. A voided, refunded or disputed payment says so above the lines, in words.
 */
export async function ReceiptView({ params }: { params: PageProps<"/receipts/[paymentId]">["params"] }) {
  const { paymentId } = await params;
  await requirePageUser(`/receipts/${encodeURIComponent(paymentId)}`);
  const receipt = await getPaymentReceipt(paymentId);
  if (!receipt) notFound();
  const notice = receiptNotice(receipt, receipt.timeZone);
  const back = backLink(receipt);

  return (
    <div data-print="receipt" className="flex flex-col gap-6">
      <PageHeader
        eyebrow={receipt.gymName ?? undefined}
        title="Receipt"
        actions={
          <>
            <PrintButton />
            <Link href={back.href} className={buttonVariants({ variant: "outline" })}>
              {back.label}
            </Link>
          </>
        }
      />
      <div data-rises className="flex flex-col gap-6">
        {notice ? <StatusPanel badge={<PaymentStatusBadge status={receipt.status} />} title={notice} /> : null}
        <Card size="lg">
          <CardContent>
            <DetailList items={receiptItems(receipt)} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
