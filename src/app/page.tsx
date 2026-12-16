import { Suspense } from "react";
import { Main } from "@/components/main";
import { LandingActions, LandingActionsFallback } from "./landing-actions";

export default function Home() {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-16 sm:py-24">
      <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
        Your gym, without the front-desk queue.
      </h1>
      <p className="mt-4 max-w-lg text-lg text-muted-foreground">
        Manage your membership, check in with your phone, and book classes in seconds.
      </p>
      <Suspense fallback={<LandingActionsFallback />}>
        <LandingActions />
      </Suspense>
    </Main>
  );
}
