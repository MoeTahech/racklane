import Image from "next/image";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DisplayTitle } from "@/components/display-title";
import { PriceValue } from "@/components/stat-tile";
import { loadPublicOffer } from "@/lib/services/memberships/public-offer";
import { LandingActions, LandingActionsFallback } from "./landing-actions";
import { LandingContainer } from "./landing-container";
import { DriftLayers, Entrance } from "./landing-motion";
import day from "./photos/day.webp";
import { PlanBuilder, PlanBuilderFallback } from "./plan-builder";

/** The container's width, or on phones the width that fills the photo's box, higher than the strip. */
const DAY_SIZES = "(min-width: 75rem) 1104px, max(92vw, 510px)";

/** The Day Pass over its photo. It has the same height with and without the price. */
function DayPassStrip({ children }: { children?: ReactNode }) {
  return (
    <Entrance className="mt-[clamp(28px,4vw,48px)]">
      <DriftLayers className="relative isolate flex min-h-[clamp(170px,19vw,230px)] items-center justify-between gap-5 overflow-hidden rounded-3xl bg-landing-surface p-[clamp(20px,3vw,40px)] max-[22.5rem]:flex-col max-[22.5rem]:items-start max-[22.5rem]:justify-center max-[22.5rem]:gap-3">
        {/*
         * On phones a larger crop from the lower right: it puts darker parts behind the words, without more shade.
         * It has little to spare at the bottom, so it drifts less there.
         */}
        <div className="absolute inset-x-0 -top-[90%] -bottom-[10%] -z-10 translate-y-[calc(var(--drift,0)*4%)] will-change-[translate] md:-inset-y-[30%] md:translate-y-[calc(var(--drift,0)*16%)]">
          <Image src={day} alt="" fill sizes={DAY_SIZES} className="object-cover object-[100%_90%] md:object-center" />
        </div>
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-landing/93 from-20% to-landing/25" />
        <div>
          <DisplayTitle as="h3" size="strip">
            Just visiting?
          </DisplayTitle>
          <p className="mt-1.5">A Day Pass lasts until closing.</p>
        </div>
        {children}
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
        <DayPassStrip>{dayPassCents === null ? null : <PriceValue cents={dayPassCents} size="strip" />}</DayPassStrip>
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
