import Image from "next/image";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DisplayTitle } from "@/components/display-title";
import { HOW_TO_JOIN } from "@/components/layout/nav";
import { SectionLink } from "@/components/section-link";
import { PriceValue } from "@/components/stat-value";
import { loadPublicOffer } from "@/lib/services/memberships/public-offer";
import { cn } from "@/lib/utils";
import { LandingActions, LandingActionsFallback, SECOND_BUTTON } from "./landing-actions";
import { LandingContainer } from "./landing-container";
import { DriftLayers, Entrance } from "./landing-motion";
import day from "./photos/day.webp";
import { PlanBuilder, PlanBuilderFallback } from "./plan-builder";

/** The container's width, or on phones the width that fills the photo's box, higher than the strip. */
const DAY_SIZES = "(min-width: 75rem) 1104px, max(92vw, 720px)";

/**
 * The Day Pass over its photo: the words left and the price and link right, or on phones the words low in the
 * photo and the price and link on one row below them. It has the same height with and without the price. The
 * shade is darkest behind the words, and keeps the photo no lighter than `landing-photo` behind them and the
 * link's text wherever it has drifted to.
 */
function DayPassStrip({ price }: { price?: ReactNode }) {
  return (
    <Entrance className="mt-[clamp(28px,4vw,48px)]">
      <DriftLayers className="relative isolate flex min-h-75 flex-col justify-end gap-5 overflow-hidden rounded-3xl bg-landing-surface p-[clamp(20px,3vw,40px)] md:min-h-[clamp(170px,19vw,230px)] md:flex-row md:items-center md:justify-between">
        <div className="absolute inset-x-0 -inset-y-[30%] -z-10 translate-y-[calc(var(--drift,0)*16%)] will-change-[translate]">
          <Image src={day} alt="" fill sizes={DAY_SIZES} className="object-cover" />
        </div>
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-landing/95 from-35% to-landing/30 md:bg-linear-to-r md:from-landing/93 md:from-20% md:via-landing/50 md:via-58% md:to-landing/74" />
        <div className="max-w-100">
          <DisplayTitle as="h3" size="strip">
            Just visiting?
          </DisplayTitle>
          <p className="mt-1.5 text-balance">
            Used your free day? A Day Pass lasts until closing. Pay at the front desk.
          </p>
        </div>
        <div className="flex items-center gap-[clamp(16px,2.6vw,36px)]">
          {price}
          <SectionLink section={HOW_TO_JOIN.section} className={cn(SECOND_BUTTON, "ml-auto")}>
            {HOW_TO_JOIN.label}
          </SectionLink>
        </div>
      </DriftLayers>
    </Entrance>
  );
}

/** A failed read (null) keeps the strip without a price; a Day Pass that isn't on sale has no strip. */
export async function PlansOffer() {
  await connection();
  const offer = await loadPublicOffer();
  const dayPassCents = offer?.dayPassCents ?? null;
  return (
    <>
      <PlanBuilder
        plans={offer?.plans ?? []}
        action={
          <Suspense fallback={<LandingActionsFallback place="pass" />}>
            <LandingActions place="pass" />
          </Suspense>
        }
      />
      {offer && dayPassCents === null ? null : (
        <DayPassStrip price={dayPassCents === null ? null : <PriceValue cents={dayPassCents} size="strip" />} />
      )}
    </>
  );
}

export function PlansOfferFallback() {
  return (
    <>
      <PlanBuilderFallback
        action={<LandingActionsFallback place="pass" />}
        note={<noscript>Turn on JavaScript to see our prices, or ask at the front desk.</noscript>}
      />
      <DayPassStrip />
    </>
  );
}

/** "Build your plan" and the Day Pass. Title and text are in the static shell; the offer waits for the visit. */
export function PlansSection() {
  return (
    <section id="plans" aria-labelledby="plans-title" tabIndex={-1} className="scroll-mt-21 pb-[clamp(64px,8vw,120px)] outline-none">
      <LandingContainer>
        <Entrance className="mb-[clamp(22px,3vw,38px)]">
          <DisplayTitle as="h2" size="section" id="plans-title">
            Build your plan
          </DisplayTitle>
          <p className="mt-3.5 max-w-120 text-[clamp(16px,1.4vw,19px)] leading-normal text-pretty text-landing-muted">
            Longer plans cost less each month, and you can freeze them when you travel or get injured.
          </p>
        </Entrance>
        <Suspense fallback={<PlansOfferFallback />}>
          <PlansOffer />
        </Suspense>
      </LandingContainer>
    </section>
  );
}
