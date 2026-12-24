import { receiptPath } from "@/lib/memberships-ui/display";
import { TextLink } from "./text-link";

/**
 * A payment row's link to its printable receipt. `context` is visually hidden text after "Receipt"
 * (`receiptLinkContext`), so each link in a list has its own accessible name that starts with the
 * visible word. Not prefetched: a list can hold many rows, and a receipt is opened rarely.
 */
export function ReceiptLink({ paymentId, context }: { paymentId: string; context: string }) {
  return (
    <TextLink href={receiptPath(paymentId)} prefetch={false}>
      Receipt<span className="sr-only">{context}</span>
    </TextLink>
  );
}
