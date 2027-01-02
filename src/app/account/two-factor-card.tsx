import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionUser } from "@/lib/auth/guards";
import { TWO_FACTOR_PATH } from "@/lib/auth/redirect";

/** For admins, and for anyone who still has two-factor on; nothing for everyone else. */
export function TwoFactorCard({ user }: { user: Pick<SessionUser, "role" | "twoFactorEnabled"> }) {
  if (user.role !== "ADMIN" && !user.twoFactorEnabled) return null;
  return (
    <Card size="lg">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Two-factor sign-in
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p>
          {user.twoFactorEnabled
            ? "On. When you sign in, you enter a code from your authenticator app after your password."
            : "Off. Protect your account with a code from an authenticator app when you sign in."}
        </p>
      </CardContent>
      <CardFooter>
        <Link href={TWO_FACTOR_PATH} className={buttonVariants({ variant: user.twoFactorEnabled ? "outline" : "default" })}>
          {user.twoFactorEnabled ? "Manage two-factor sign-in" : "Set up two-factor sign-in"}
        </Link>
      </CardFooter>
    </Card>
  );
}
