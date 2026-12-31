import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CountChip } from "./count-chip";
import { InitialsAvatar } from "./layout/initials-avatar";
import { TextLink } from "./text-link";

type HeaderProps = { title: string; description?: ReactNode; actions?: ReactNode };

type PageHeaderProps = HeaderProps & {
  /** A short fact beside the title, below it where both don't fit, e.g. today's date. Not part of the heading. */
  note?: ReactNode;
  /** A link above the title to the list the page belongs to, e.g. "All members". */
  back?: { href: string; label: string };
  /** The title is this person's name: their initials stand beside it. */
  person?: boolean;
  /** A small label above the title, rendered inside the `<h1>` so the heading reads "eyebrow, title". */
  eyebrow?: string;
  /** `lg` is the membership page's plan name: up to 72 px, smaller for a long name. */
  size?: "default" | "lg";
  /**
   * A long list's `ListPages` in its own `<Suspense>`, at the end of the title's row. From `md` up and not on paper; the row
   * is as high without it, so nothing moves when it arrives.
   */
  pages?: ReactNode;
};

/** Titles up to this length stay on one line of a 390 px phone at the large size, e.g. "Premium 3 months". */
const SHORT_TITLE = 16;

function titleSize(size: PageHeaderProps["size"], title: string): string {
  if (size !== "lg") return "text-4xl sm:text-[2.75rem] compact:text-[2.125rem] compact:md:text-[2.5rem]";
  return title.length > SHORT_TITLE ? "text-4xl sm:text-[2.75rem] lg:text-[3.5rem]" : "text-[2.75rem] lg:text-7xl";
}

/** The page's `<h1>`, with optional eyebrow, note, description, actions and page switch. */
export function PageHeader({ title, back, person = false, eyebrow, note, description, actions, size, pages }: PageHeaderProps) {
  const heading = (
    <div className={cn("min-w-0", note && "flex flex-wrap items-baseline gap-x-3.5 gap-y-0.5")}>
      <h1 className={cn("display-heading wrap-anywhere text-foreground", titleSize(size, title))}>
        {eyebrow ? (
          <>
            <span
              className={cn(
                "mb-2 block font-sans font-semibold text-link",
                // `leading-normal` after the size, which would drop it.
                size === "lg" ? "text-[0.9375rem] leading-normal tracking-normal normal-case" : "text-sm leading-normal tracking-widest",
              )}
            >
              {eyebrow}
            </span>
            <span className="sr-only">, </span>
          </>
        ) : null}
        {title}
      </h1>
      {note ? <p className="text-[0.9375rem] text-muted-foreground">{note}</p> : null}
      {description ? <p className="mt-1.5 text-sm text-muted-foreground compact:mt-1">{description}</p> : null}
    </div>
  );
  return (
    <>
      {back ? (
        <p className="mb-5 compact:mb-2">
          <TextLink href={back.href} className="text-[0.9375rem] no-underline hover:underline">
            {back.label}
          </TextLink>
        </p>
      ) : null}
      {/* The actions go under the title where both don't fit: a title breaks anywhere, so it would shrink to one letter a line. */}
      <div
        className={cn(
          "mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-between compact:mb-3.5",
          person ? "gap-5 sm:items-center compact:gap-3" : "sm:items-end",
        )}
      >
        {person ? (
          <div className="flex min-w-0 items-center gap-4.5 compact:gap-3.5">
            <InitialsAvatar name={title} tone="surface" size="xl" />
            {heading}
          </div>
        ) : (
          heading
        )}
        {actions ? <div className={cn("flex shrink-0 flex-wrap gap-2", person && "max-sm:*:flex-1")}>{actions}</div> : null}
        {pages ? (
          // The negative margin takes the 44 px arrows of a touch screen out of the row's height.
          <div data-slot="header-pages" className="-my-1 hidden shrink-0 self-center md:block print:hidden">
            {pages}
          </div>
        ) : null}
      </div>
    </>
  );
}

type SectionHeaderProps = HeaderProps & {
  /** What the section holds, in words: "5 people". A chip after the title, part of the heading. */
  count?: string;
  /** The count is of things that wait for the admin, so its chip is orange: "2 waiting". */
  waiting?: boolean;
};

/** A section `<h2>` within a page. */
export function SectionHeader({ title, description, actions, count, waiting }: SectionHeaderProps) {
  return (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between compact:mb-2">
      <div className="min-w-0">
        <h2 className="display-heading text-2xl wrap-anywhere text-foreground compact:text-[1.375rem]">
          {title}
          {count ? (
            <>
              {" "}
              <CountChip waiting={waiting}>{count}</CountChip>
            </>
          ) : null}
        </h2>
        {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
