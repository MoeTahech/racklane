import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetWhenHidden } from "@/components/reset-when-hidden";
import { GuestOnly } from "../guest-only";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <Suspense>
      <GuestOnly searchParams={searchParams}>
        <ResetWhenHidden>
          <ForgotPasswordForm />
        </ResetWhenHidden>
      </GuestOnly>
    </Suspense>
  );
}
