"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { shortName } from "@/lib/display-name";
import { InitialsAvatar } from "./initials-avatar";
import { ACCOUNT_HREF, accountNavItem, accountPillClass, isNavItemActive } from "./nav";

function AccountPillLink({ name, current }: { name: string; current: boolean }) {
  return (
    <Link
      href={ACCOUNT_HREF}
      data-slot="nav-link"
      aria-current={current ? "page" : undefined}
      className={accountPillClass}
    >
      <InitialsAvatar name={name} />
      <span className="max-w-40 truncate">{shortName(name)}</span>
    </Link>
  );
}

/**
 * Header link to the account page, marked current there. `usePathname` suspends under dynamic
 * params, so render inside `<Suspense fallback={<AccountPillFallback … />}>`.
 */
export function AccountPill({ name }: { name: string }) {
  const pathname = usePathname();
  return <AccountPillLink name={name} current={isNavItemActive(accountNavItem(name), pathname)} />;
}

/** `AccountPill` without the current marker, for its Suspense fallback. */
export function AccountPillFallback({ name }: { name: string }) {
  return <AccountPillLink name={name} current={false} />;
}
