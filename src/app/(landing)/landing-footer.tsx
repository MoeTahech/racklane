import { Suspense, type ReactNode } from "react";
import { HOW_TO_JOIN, LANDING_SECTIONS } from "@/components/layout/nav";
import { Wordmark } from "@/components/layout/wordmark";
import { SectionLink } from "@/components/section-link";
import { cn } from "@/lib/utils";
import { loadHoursLines, NO_HOURS, NO_SCRIPT_HOURS } from "./gym-hours";
import { LandingContainer } from "./landing-container";

function ColumnTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-2.5 leading-[1.4] font-semibold text-landing-foreground">
      {children}
    </h2>
  );
}

/** Two lines high from the start, as many as the usual week needs. */
const HOURS_SPACE = "min-h-12.5";

export async function FooterHours() {
  const lines = await loadHoursLines();
  if (lines.length === 0) return <p className={HOURS_SPACE}>{NO_HOURS}</p>;
  return (
    <dl className={cn("grid content-start gap-1", HOURS_SPACE)}>
      {lines.map(({ days, hours }) => (
        <div key={days} className="flex flex-wrap gap-x-3.5">
          <dt>{days}</dt>
          <dd className="font-semibold text-landing-foreground">{hours}</dd>
        </div>
      ))}
    </dl>
  );
}

function FooterHoursFallback() {
  return (
    <div className={HOURS_SPACE}>
      <noscript>{NO_SCRIPT_HOURS}</noscript>
    </div>
  );
}

/**
 * The landing page's footer, next to `Main`, not in it. Four columns from `md`, two below. The scroll margin
 * keeps a focused link clear of the header's bar, which on a phone lies over the footer too.
 */
export function LandingFooter() {
  return (
    <footer className="border-t border-landing-border/60 bg-landing pt-[clamp(40px,5vw,64px)] pb-8 text-[15px] leading-normal text-landing-muted [&_a]:scroll-mt-21 [&_a]:scroll-mb-2">
      <LandingContainer>
        <div className="grid grid-cols-2 gap-x-[clamp(24px,4vw,56px)] gap-y-8 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,.8fr)]">
          <div className="col-span-2 flex flex-col items-start gap-3 text-landing-foreground md:col-span-1">
            <Wordmark />
            <p className="text-landing-muted">Your first day is free.</p>
          </div>
          <div className="col-span-2 md:col-span-1">
            <ColumnTitle>Opening hours</ColumnTitle>
            <Suspense fallback={<FooterHoursFallback />}>
              <FooterHours />
            </Suspense>
          </div>
          <div>
            <ColumnTitle>Visit us</ColumnTitle>
            <address className="not-italic">
              24 Example Street
              <br />
              Sample address
            </address>
          </div>
          <nav aria-labelledby="footer-explore">
            <ColumnTitle id="footer-explore">Explore</ColumnTitle>
            <ul>
              {[...LANDING_SECTIONS, HOW_TO_JOIN].map(({ section, label }) => (
                <li key={section}>
                  <SectionLink
                    section={section}
                    className="inline-flex min-h-8.5 items-center rounded-md transition-colors hover:text-landing-hover pointer-coarse:min-h-11"
                  >
                    {label}
                  </SectionLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="mt-[clamp(28px,4vw,44px)] border-t border-landing-border/60 pt-4.5 text-sm leading-normal text-landing-muted/85">
          Prototype with sample prices, hours and address. Photos: Unsplash and Pexels.
        </p>
      </LandingContainer>
    </footer>
  );
}
