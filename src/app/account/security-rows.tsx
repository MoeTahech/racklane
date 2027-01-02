import { LockIcon, MailIcon, ShieldCheckIcon } from "lucide-react";
import Link from "next/link";
import { LinkRow, LinkRows } from "@/components/link-rows";
import { buttonVariants } from "@/components/ui/button";
import type { SessionUser } from "@/lib/auth/guards";
import { TWO_FACTOR_PATH } from "@/lib/auth/redirect";

type SecurityRowsProps = { user: Pick<SessionUser, "email" | "role" | "twoFactorEnabled">; emailConfirmed: boolean };

/**
 * How the person signs in: their email, their password, and two-factor sign-in for admins and for anyone who still has it
 * on. Setting that up is the page's one filled button, since an admin can't work without it.
 */
export function SecurityRows({ user, emailConfirmed }: SecurityRowsProps) {
  const { twoFactorEnabled } = user;
  return (
    <LinkRows>
      <LinkRow icon={MailIcon} title="Email" detail={user.email} end={emailConfirmed ? "Confirmed" : "Not confirmed"} />
      <LinkRow
        icon={LockIcon}
        title="Password"
        detail={
          <>
            We email you a link<span className="max-md:hidden"> to choose a new one</span>
          </>
        }
        end={
          <Link href="/forgot-password" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Reset password
          </Link>
        }
      />
      {user.role === "ADMIN" || twoFactorEnabled ? (
        <LinkRow
          icon={ShieldCheckIcon}
          title="Two-factor sign-in"
          detail={
            twoFactorEnabled
              ? "On. When you sign in, you enter a code from your authenticator app after your password."
              : "Off. Protect your account with a code from an authenticator app when you sign in."
          }
          end={
            <Link href={TWO_FACTOR_PATH} className={buttonVariants({ variant: twoFactorEnabled ? "secondary" : "default", size: "sm" })}>
              {twoFactorEnabled ? "Manage" : "Set up"}
              <span className="sr-only"> two-factor sign-in</span>
            </Link>
          }
        />
      ) : null}
    </LinkRows>
  );
}
