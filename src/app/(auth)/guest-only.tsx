import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth/session";
import { afterSignInPath } from "@/lib/auth/redirect";

/**
 * Renders a guest-only page's form for signed-out visitors and sends a signed-in one where a sign-in
 * would (`afterSignInPath`). Render inside the page's `<Suspense>`: it reads the session.
 */
export async function GuestOnly({
  searchParams,
  children,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  children: ReactNode;
}) {
  if (await getSessionUser()) redirect(afterSignInPath((await searchParams).next));
  return children;
}
