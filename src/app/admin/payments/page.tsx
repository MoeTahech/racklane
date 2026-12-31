import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { loadPaymentsList, PaymentsList, PaymentsPages } from "./payments-list";

export const metadata: Metadata = { title: "Payments" };

export default function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  // One load for the list and the title's page switch. Nothing waits for it outside their `<Suspense>`.
  const list = loadPaymentsList(searchParams);
  return (
    <Main>
      <PageHeader
        title="Payments"
        pages={
          <Suspense fallback={null}>
            <PaymentsPages list={list} />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <PaymentsList list={list} />
      </Suspense>
    </Main>
  );
}
