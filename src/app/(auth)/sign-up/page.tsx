import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetWhenHidden } from "@/components/reset-when-hidden";
import { GuestOnly } from "../guest-only";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  return (
    <Suspense>
      <GuestOnly searchParams={searchParams}>
        <ResetWhenHidden>
          <SignUpForm />
        </ResetWhenHidden>
      </GuestOnly>
    </Suspense>
  );
}
