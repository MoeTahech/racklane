import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/page-container";
import { SectionHeader } from "@/components/page-header";
import { ProfileHeader } from "@/components/profile-header";
import { SignOutButton } from "@/components/sign-out-button";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/lib/auth/constants";
import { requirePageUser } from "@/lib/auth/session";
import { getMyMemberships } from "@/lib/services/memberships/queries";
import { isMyEmailConfirmed } from "@/lib/services/users";
import { MembershipRows } from "./membership-rows";
import { SecurityRows } from "./security-rows";

export const metadata: Metadata = { title: "Account" };

async function Profile() {
  const { name, email, role } = await requirePageUser("/account");
  return <ProfileHeader name={name} email={email} role={role === "MEMBER" ? undefined : ROLE_LABELS[role]} />;
}

async function Membership() {
  await requirePageUser("/account");
  return <MembershipRows view={await getMyMemberships()} now={new Date()} />;
}

async function Security() {
  const user = await requirePageUser("/account");
  return (
    <>
      <SecurityRows user={user} emailConfirmed={await isMyEmailConfirmed()} />
      <div className="mt-4.5 flex justify-center">
        <SignOutButton />
      </div>
    </>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <Skeleton className="size-17 rounded-full" />
      <Skeleton className="mt-1.5 h-9 w-48 md:h-10" />
      <Skeleton className="h-5 w-40" />
    </div>
  );
}

export default function AccountPage() {
  return (
    <PageContainer width="narrow" compact>
      <div className="flex flex-col gap-4.5">
        <Suspense fallback={<ProfileSkeleton />}>
          <Profile />
        </Suspense>
        <div data-rises className="flex flex-col gap-4.5">
          <section>
            <SectionHeader title="Membership" />
            <Suspense fallback={<Skeleton className="h-32 rounded-2xl" />}>
              <Membership />
            </Suspense>
          </section>
          <section>
            <SectionHeader title="Sign-in and security" />
            <Suspense fallback={<Skeleton className="h-32 rounded-2xl" />}>
              <Security />
            </Suspense>
          </section>
        </div>
      </div>
    </PageContainer>
  );
}
