import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

/** As high as one `xl` button. */
const ROW = "min-h-13.5";

function ActionLink({ href, children }: { href: "/account" | "/sign-up"; children: string }) {
  return (
    <Link href={href} className={buttonVariants({ size: "xl" })}>
      {children}
      <ArrowRightIcon />
    </Link>
  );
}

/** Display only: the landing page never decides access, so the browser-cached user is enough. */
export async function LandingActions() {
  const user = await getCurrentUser();
  return (
    <div className={ROW}>
      {user ? (
        <ActionLink href="/account">Go to your account</ActionLink>
      ) : (
        <ActionLink href="/sign-up">Create an account</ActionLink>
      )}
    </div>
  );
}

/**
 * Reserves one `xl` button row and shows nothing, so no wrong button flashes before the session is
 * known. The header's links are streamed too, so without JavaScript this row is the only way in.
 */
export function LandingActionsFallback({ centered = false }: { centered?: boolean }) {
  return (
    <div className={ROW}>
      <noscript>
        <div className={cn("flex flex-wrap gap-2.5", centered && "justify-center")}>
          <ActionLink href="/sign-up">Create an account</ActionLink>
          <Link href="/sign-in" className={buttonVariants({ variant: "landing-outline", size: "xl" })}>
            Sign in
          </Link>
        </div>
      </noscript>
    </div>
  );
}
