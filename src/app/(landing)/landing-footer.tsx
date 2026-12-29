import { Wordmark } from "@/components/layout/wordmark";
import { LandingContainer } from "./landing-container";

/** The landing page's footer, next to `Main`, not in it. */
export function LandingFooter() {
  return (
    <footer className="bg-landing pt-5 pb-8 text-landing-foreground">
      <LandingContainer>
        <div className="flex flex-wrap items-center justify-between gap-x-7.5 gap-y-2.5">
          <Wordmark />
          <p className="text-[15px] text-landing-muted">
            Prototype with sample prices and hours. Photos: Unsplash and Pexels.
          </p>
        </div>
      </LandingContainer>
    </footer>
  );
}
