import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";

/** Display only: the landing page never decides access, so the browser-cached user is enough. */
export async function LandingActions() {
  const user = await getCurrentUser();
  if (user) {
    return (
      <div className="mt-8">
        <Link href="/account" className={buttonVariants({ size: "lg" })}>
          Go to your account
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <Link href="/sign-up" className={buttonVariants({ size: "lg" })}>
        Create an account
      </Link>
      <Link href="/sign-in" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Sign in
      </Link>
    </div>
  );
}

/** Reserves one `lg` button row and shows nothing, so no wrong buttons flash before the session is known. */
export function LandingActionsFallback() {
  return <div aria-hidden className="mt-8 min-h-11" />;
}
