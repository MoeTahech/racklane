import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { InitialsAvatar } from "./layout/initials-avatar";
import { TextLink } from "./text-link";

type HeaderProps = { title: string; description?: ReactNode; actions?: ReactNode };

type PageHeaderProps = HeaderProps & {
  /** A link above the title to the list the page belongs to, e.g. "All members". */
  back?: { href: string; label: string };
  /** The title is this person's name: their initials stand beside it. */
  person?: boolean;
  /** A small label above the title, rendered inside the `<h1>` so the heading reads "eyebrow, title". */
  eyebrow?: string;
  /** `lg` is the membership page's plan name: up to 72 px, smaller for a long name. */
  size?: "default" | "lg";
};

/** Titles up to this length stay on one line of a 390 px phone at the large size, e.g. "Premium 3 months". */
const SHORT_TITLE = 16;

function titleSize(size: PageHeaderProps["size"], title: string): string {
  if (size !== "lg") return "text-4xl sm:text-[2.75rem]";
  return title.length > SHORT_TITLE ? "text-4xl sm:text-[2.75rem] lg:text-[3.5rem]" : "text-[2.75rem] lg:text-7xl";
}

/** The page's `<h1>`, with optional eyebrow, description and actions. */
export function PageHeader({ title, back, person = false, eyebrow, description, actions, size }: PageHeaderProps) {
  const heading = (
    <div className="min-w-0">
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
      {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
  return (
    <>
      {back ? (
        <p className="mb-5">
          <TextLink href={back.href} className="text-[0.9375rem] no-underline hover:underline">
            {back.label}
          </TextLink>
        </p>
      ) : null}
      {/* The actions go under the title where both don't fit: a title breaks anywhere, so it would shrink to one letter a line. */}
      <div className={cn("mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-between", person ? "gap-5 sm:items-center" : "sm:items-end")}>
        {person ? (
          <div className="flex min-w-0 items-center gap-4.5">
            <InitialsAvatar name={title} tone="surface" size="xl" />
            {heading}
          </div>
        ) : (
          heading
        )}
        {actions ? <div className={cn("flex shrink-0 flex-wrap gap-2", person && "max-sm:*:flex-1")}>{actions}</div> : null}
      </div>
    </>
  );
}

/** A section `<h2>` within a page. `note` is a short fact after the title, e.g. how many the section lists; part of the heading. */
export function SectionHeader({ title, description, actions, note }: HeaderProps & { note?: string }) {
  return (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="display-heading text-2xl wrap-anywhere text-foreground">
          {title}
          {note ? (
            <>
              {" "}
              <span className="ms-1 inline-block font-sans text-[0.9375rem] font-semibold tracking-normal text-muted-foreground normal-case">
                {note}
              </span>
            </>
          ) : null}
        </h2>
        {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
