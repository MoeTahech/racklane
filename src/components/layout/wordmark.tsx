import Link from "next/link";
import { APP_NAME_PARTS } from "@/lib/brand";

/** The product name as a home link, its second part in the brand colour; read as one word. */
export function Wordmark() {
  const [first, second] = APP_NAME_PARTS;
  return (
    <Link href="/" className="rounded-md font-display text-2xl leading-none font-extrabold tracking-wide uppercase">
      <span>{first}</span>
      <span className="text-primary">{second}</span>
    </Link>
  );
}
