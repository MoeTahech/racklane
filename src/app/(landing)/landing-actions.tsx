import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

const LABELS = { "/account": "Go to your account", "/sign-up": "Create an account" } as const;

type Target = keyof typeof LABELS;

/** Where the button is: beside "See plans", across the pass, or centered in the ending. */
type Place = "opening" | "pass" | "ending";

function buttonClass(place: Place) {
  return cn(buttonVariants({ size: "xl" }), "hover-fill hover:bg-primary", place === "pass" && "w-full");
}

/** The second button beside the account button, e.g. "See plans". */
export const SECOND_BUTTON = cn(
  buttonVariants({ variant: "landing-outline", size: "xl" }),
  "hover-fill [--hover-fill:var(--landing-foreground)] hover:bg-header/45",
);

/** The arrow gives way on narrow phones, so "See plans" stays on the same row from 360 px. */
function ButtonContent({ href, place }: { href: Target; place: Place }) {
  return (
    <>
      {LABELS[href]}
      <ArrowRightIcon className={place === "opening" ? "max-[24.375rem]:hidden" : undefined} />
    </>
  );
}

function ActionLink({ href, place }: { href: Target; place: Place }) {
  return (
    <Link href={href} className={buttonClass(place)}>
      <ButtonContent href={href} place={place} />
    </Link>
  );
}

/**
 * As high as one `xl` button. In the opening it is also as wide as the wider of the two buttons, held by
 * invisible copies, so "See plans" beside it stays where it is when the button arrives.
 */
function ActionRow({ place, children }: { place: Place; children: ReactNode }) {
  if (place !== "opening") return <div className="min-h-13.5">{children}</div>;
  return (
    <div className="grid min-h-13.5 *:col-start-1 *:row-start-1">
      {(["/account", "/sign-up"] as const).map((href) => (
        <span key={href} aria-hidden className={cn(buttonClass(place), "invisible")}>
          <ButtonContent href={href} place={place} />
        </span>
      ))}
      {children}
    </div>
  );
}

/** Display only: the landing page never decides access, so the browser-cached user is enough. */
export async function LandingActions({ place }: { place: Place }) {
  const user = await getCurrentUser();
  return (
    <ActionRow place={place}>
      <ActionLink href={user ? "/account" : "/sign-up"} place={place} />
    </ActionRow>
  );
}

const NO_SCRIPT_ROW: Record<Place, string> = {
  opening: "flex flex-col gap-2.5",
  pass: "flex flex-col gap-2.5",
  ending: "flex flex-wrap justify-center gap-2.5",
};

/**
 * Reserves the button's space and shows nothing, so no wrong button flashes before the session is
 * known. Without JavaScript the button never arrives, so the visitor gets both links here.
 */
export function LandingActionsFallback({ place }: { place: Place }) {
  return (
    <ActionRow place={place}>
      <noscript>
        <div className={NO_SCRIPT_ROW[place]}>
          <ActionLink href="/sign-up" place={place} />
          <Link href="/sign-in" className={SECOND_BUTTON}>
            Sign in
          </Link>
        </div>
      </noscript>
    </ActionRow>
  );
}
