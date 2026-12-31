import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentsList } from "./payments-list";

export const metadata: Metadata = { title: "Payments" };

export default function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  return (
    <Main>
      <PageHeader title="Payments" />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <PaymentsList searchParams={searchParams} />
      </Suspense>
    </Main>
  );
}
