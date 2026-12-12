import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetWhenHidden } from "@/components/reset-when-hidden";
import { GuestOnly } from "../guest-only";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <Suspense>
      <GuestOnly searchParams={searchParams}>
        <ResetWhenHidden>
          <SignInForm />
        </ResetWhenHidden>
      </GuestOnly>
    </Suspense>
  );
}
