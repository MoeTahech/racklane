import Link from "next/link";
import { APP_NAME, APP_NAME_PARTS } from "@/lib/brand";
import { LogoMark } from "./logo-mark";

/**
 * The product name as a home link, with the logo mark drawn in place of its first letter and the
 * second part in the brand colour. The mark stands on the letters' baseline. Screen readers get the
 * whole name once, from the visually hidden text.
 */
export function Wordmark() {
  const [first, second] = APP_NAME_PARTS;
  return (
    <Link href="/" className="relative block h-8 rounded-md">
      <span className="sr-only">{APP_NAME}</span>
      <span
        aria-hidden
        className="flex items-baseline font-display text-[1.625rem] leading-none font-extrabold tracking-wide uppercase"
      >
        <LogoMark className="mr-px" />
        <span>{first.slice(1)}</span>
        <span className="text-primary">{second}</span>
      </span>
    </Link>
  );
}
