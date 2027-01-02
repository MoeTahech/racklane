import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { ReceiptView } from "./receipt-view";

export const metadata: Metadata = { title: "Receipt" };

function ReceiptSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-10 w-48 sm:h-12" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

export default function ReceiptPage({ params }: PageProps<"/receipts/[paymentId]">) {
  return (
    <PageContainer width="narrow">
      <Suspense fallback={<ReceiptSkeleton />}>
        <ReceiptView params={params} />
      </Suspense>
    </PageContainer>
  );
}
