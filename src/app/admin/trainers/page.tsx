import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/main";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { InviteTrainer } from "./invite-forms";
import { TrainersOverview } from "./trainers-overview";

export const metadata: Metadata = { title: "Trainers" };

export default function AdminTrainersPage({ searchParams }: PageProps<"/admin/trainers">) {
  return (
    <Main>
      <PageHeader title="Trainers" actions={<InviteTrainer />} />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <TrainersOverview searchParams={searchParams} />
      </Suspense>
    </Main>
  );
}
