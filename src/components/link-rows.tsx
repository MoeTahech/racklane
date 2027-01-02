import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** Rows of a few different things in one panel, for a page of settings. Records of one kind go in a `DataTable`. */
export function LinkRows({ children }: { children: ReactNode }) {
  return (
    <Card className="gap-0 rounded-2xl py-0 text-[0.9375rem]">
      <ul>{children}</ul>
    </Card>
  );
}

type LinkRowProps = {
  icon: LucideIcon;
  title: string;
  detail?: ReactNode;
  /** Where the row leads: all of it is the link, named by its title. */
  href?: string;
  /** At the end: a status label, a word, or a button in a row without `href`. */
  end?: ReactNode;
};

export function LinkRow({ icon: Icon, title, detail, href, end }: LinkRowProps) {
  return (
    <li className="group/link-row relative flex min-h-16 items-center gap-3.5 border-t px-4 py-2.25 first:border-t-0 has-[a[data-slot=row-link]]:hover:bg-accent/50">
      <span
        aria-hidden
        className="flex size-9.5 shrink-0 items-center justify-center rounded-[0.6875rem] border border-transparent bg-accent text-accent-foreground max-[360px]:hidden"
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 leading-snug wrap-anywhere">
        <p className="font-semibold">
          {href ? (
            // Drawn inside the row: the panel would cut an outline around it.
            <Link
              href={href}
              data-slot="row-link"
              className="outline-none after:absolute after:inset-0 focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring focus-visible:after:outline-solid"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
      </div>
      {end ? <div className="shrink-0 text-sm text-muted-foreground">{end}</div> : null}
      {href ? (
        <ChevronRightIcon
          aria-hidden
          className="size-4.5 shrink-0 text-muted-foreground transition-transform duration-300 motion-safe:group-hover/link-row:translate-x-1 print:hidden"
        />
      ) : null}
    </li>
  );
}
