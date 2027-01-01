import type { ReactNode } from "react";
import { Card, CardTitle } from "@/components/ui/card";

/**
 * One card beside the page's main one, for what can be done with it: `SidePanelPart`s, then `SidePanelLine`s, each only
 * when it has something to say. The lines stand at the bottom when the panel is higher than what it holds.
 */
export function SidePanel({ children }: { children: ReactNode }) {
  return (
    <div data-slot="side-panel" className="@container/side-panel flex">
      <Card size="lg" className="w-full gap-0 py-0 text-[0.9375rem] data-[size=lg]:rounded-3xl">
        {children}
      </Card>
    </div>
  );
}

/** A part with a title, its text and its controls, one below the other. */
export function SidePanelPart({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section data-slot="side-panel-part" className="flex flex-col gap-2.25 border-t px-5 py-4.25 first:border-t-0">
      <CardTitle role="heading" aria-level={2}>
        {title}
      </CardTitle>
      {children}
    </section>
  );
}

/** The panel's `SidePanelLine`s. */
export function SidePanelLines({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex flex-col border-t first:mt-0 first:border-t-0">{children}</div>;
}

type SidePanelLineProps = {
  title: string;
  /** What there is to say about it, a line each. */
  details: readonly string[];
  /** A status label or a short button, at the end. */
  end?: ReactNode;
};

/** Something small with a line or two of text, e.g. an add-on or a trial. */
export function SidePanelLine({ title, details, end }: SidePanelLineProps) {
  return (
    <section data-slot="side-panel-line" className="flex items-center justify-between gap-3 border-t px-5 py-3 first:border-t-0">
      <div className="min-w-0 leading-snug wrap-anywhere">
        <h2 className="font-semibold">{title}</h2>
        {details.map((detail) => (
          <p key={detail} className="text-sm text-muted-foreground">
            {detail}
          </p>
        ))}
      </div>
      {end ? <div className="shrink-0">{end}</div> : null}
    </section>
  );
}
