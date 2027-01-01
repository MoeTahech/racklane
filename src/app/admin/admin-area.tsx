import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { ADMIN_MENU_COOKIE, parseAdminMenu } from "@/components/layout/admin-menu";
import { AdminNav } from "@/components/layout/admin-nav";
import { AdminTabBar } from "@/components/layout/admin-tab-bar";
import { ADMIN_HOME } from "@/components/layout/nav";
import { adminNavBadges } from "@/components/layout/pending-freeze-count";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageUser } from "@/lib/auth/session";

/**
 * The admin area, rendered only with admin access: the menus and the page (`children`) exist only once
 * the check has passed, so no admin markup reaches anyone else. It is wider than the other pages, and `globals.css`
 * widens the site header with it (`data-admin-area`); `data-compact` gives the shared components their smaller sizes.
 * Signed-out visitors go to sign-in and admins without two-factor to its setup (a layout has no path, hence `ADMIN_HOME`);
 * any other role gets `notFound()`. The columns are for the screen only: on paper the menu is gone, and the page would take
 * its place in the narrow one. The menu sets its own width, so only it changes when it is shrunk.
 */
export async function AdminArea({ children }: { children: ReactNode }) {
  await requirePageUser(ADMIN_HOME, "ADMIN");
  const menu = parseAdminMenu((await cookies()).get(ADMIN_MENU_COOKIE)?.value);
  const badges = adminNavBadges();
  return (
    <div
      data-admin-area
      data-compact
      className="mx-auto flex w-full max-w-admin flex-1 flex-col not-print:md:grid not-print:md:grid-cols-[auto_minmax(0,1fr)]"
    >
      <AdminNav stored={menu} badges={badges} />
      <div className="min-w-0 flex-1 px-4 pt-3 pb-8 md:px-7 md:pt-2.5 md:pb-12 print:p-0">{children}</div>
      <AdminTabBar badges={badges} />
    </div>
  );
}

/** Shown to every visitor while the role check runs, so it holds nothing admin-specific. */
export function AdminAreaFallback() {
  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
