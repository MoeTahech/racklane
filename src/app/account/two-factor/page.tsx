import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CenteredPage } from "@/components/centered-card";
import { ADMIN_HOME } from "@/components/layout/nav";
import { ResetWhenHidden } from "@/components/reset-when-hidden";
import { Skeleton } from "@/components/ui/skeleton";
import { safeRedirectPath, twoFactorPath } from "@/lib/auth/redirect";
import { requirePageUser } from "@/lib/auth/session";
import { TwoFactorSetup } from "./two-factor-setup";

export const metadata: Metadata = { title: "Two-factor sign-in" };

type SearchParams = PageProps<"/account/two-factor">["searchParams"];

/** For admins, and for anyone who still has two-factor on after losing the role. */
async function TwoFactor({ searchParams }: { searchParams: SearchParams }) {
  const { next: requested } = await searchParams;
  const next = safeRedirectPath(Array.isArray(requested) ? requested[0] : requested, ADMIN_HOME);
  const pagePath = twoFactorPath(next);
  const user = await requirePageUser(pagePath);
  if (user.role !== "ADMIN" && !user.twoFactorEnabled) notFound();
  return (
    <ResetWhenHidden>
      <TwoFactorSetup enabled={user.twoFactorEnabled} isAdmin={user.role === "ADMIN"} pagePath={pagePath} next={next} />
    </ResetWhenHidden>
  );
}

export default function TwoFactorPage({ searchParams }: PageProps<"/account/two-factor">) {
  return (
    <CenteredPage>
      <Suspense fallback={<Skeleton className="h-80 w-full max-w-sm rounded-xl" />}>
        <TwoFactor searchParams={searchParams} />
      </Suspense>
    </CenteredPage>
  );
}
