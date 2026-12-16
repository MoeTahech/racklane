import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

/**
 * Unknown URLs and every `notFound()`, including admin pages seen by anyone but an admin, so it
 * never says whether the page exists. Static: Next sends it with every route.
 */
export default function NotFound() {
  return (
    <PageContainer width="narrow">
      <PageHeader title="Page not found" description="The link may be wrong, or the page may have moved." />
      <Link href="/" className={buttonVariants()}>
        Go to the home page
      </Link>
    </PageContainer>
  );
}
