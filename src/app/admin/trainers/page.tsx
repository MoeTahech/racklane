import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TrainersOverview } from "./trainers-overview";

export const metadata: Metadata = { title: "Trainers" };

export default function AdminTrainersPage() {
  return (
    <Main>
      <PageHeader title="Trainers" />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <TrainersOverview />
      </Suspense>
    </Main>
  );
}
