import Image from "next/image";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DisplayTitle } from "@/components/display-title";
import { SectionLink } from "@/components/section-link";
import { openingHoursLines } from "@/lib/opening-hours";
import { loadPublicOffer } from "@/lib/services/memberships/public-offer";
import type { GymClock } from "@/lib/services/memberships/rules";
import { cn } from "@/lib/utils";
import { LandingActions, LandingActionsFallback, SECOND_BUTTON } from "./landing-actions";
import { LandingContainer } from "./landing-container";
import { OpeningLayers } from "./landing-motion";
import { LightLanes } from "./light-lanes";
import { OpeningStatus } from "./opening-status";
import manRow from "./photos/man-row.webp";
import wall from "./photos/wall.webp";

/** After a failed read: the same message as a gym without opening hours. */
const NO_HOURS: GymClock = { timeZone: "UTC", openingHours: [] };

/** The box both photos fill, wider than the page so the man stands right of the words. */
const PHOTO_BOX = "absolute -inset-x-[42%] -top-[2%] bottom-[20%] md:-top-[3%] md:-right-[12%] md:-bottom-[3%] md:left-[24%]";

/**
 * The width the man is drawn at, his scale included. `object-cover` draws the photo wider than its box
 * when the box is tall, so the height counts too; the px values are for windows lower than the opening.
 */
const MAN_SIZES = "(min-width: 48rem) max(90vw, 163vh, 856px), max(188vw, 126vh, 804px)";

/**
 * The status and the hours: one line where the longest status fits beside the hours, else three. The
 * space is there from the start.
 */
function HoursRow({ children }: { children: ReactNode }) {
  return (
    <div className="mt-[clamp(14px,2.6svh,32px)] flex min-h-19 flex-col gap-x-6 gap-y-0.5 text-[15px] leading-6 max-[22.5rem]:text-[13px] min-[53rem]:min-h-6 min-[53rem]:flex-row min-[53rem]:flex-wrap">
      {children}
    </div>
  );
}

export async function OpeningHours() {
  await connection();
  const offer = await loadPublicOffer();
  const now = new Date();

  const { timeZone, openingHours } = offer ?? NO_HOURS;
  return (
    <HoursRow>
      <OpeningStatus timeZone={timeZone} openingHours={openingHours} serverNow={now.getTime()} />
      {openingHoursLines(openingHours).map((line) => (
        <p key={line}>{line}</p>
      ))}
    </HoursRow>
  );
}

export function OpeningHoursFallback() {
  return (
    <HoursRow>
      <noscript>Turn on JavaScript to see our opening hours, or ask at the front desk.</noscript>
    </HoursRow>
  );
}

/**
 * Wall, light lanes, man, then shades that keep the photo no lighter than `landing-title-photo` behind the
 * headline and `landing-photo` behind the small text. They count on the man's softened highlights. The man
 * moves more than the wall with the pointer, and less when the page scrolls, so he stands in front of it.
 */
function OpeningPhoto() {
  return (
    <OpeningLayers className="absolute inset-0 -z-10 overflow-hidden">
      <div
        className={cn(
          PHOTO_BOX,
          "translate-x-[calc(var(--pointer-x,0)*-10px)] translate-y-[calc(var(--pointer-y,0)*-8px+var(--scrolled,0)*14%)] scale-106 brightness-42 will-change-[translate] md:mask-l-from-58%",
        )}
      >
        <Image src={wall} alt="" fill sizes="100vw" loading="eager" className="object-cover object-[50%_20%] md:object-[50%_24%]" />
      </div>
      <LightLanes shape="opening" className="mask-opening-lanes" />
      <div
        className={cn(
          PHOTO_BOX,
          "translate-x-[calc(var(--pointer-x,0)*-34px)] translate-y-[calc(var(--pointer-y,0)*-20px+var(--scrolled,0)*5%)] scale-[calc(1.02+var(--scrolled,0)*.1)] will-change-[translate,scale]",
          "drop-shadow-[0_0_46px_var(--landing-glow-1)] drop-shadow-landing-glow-1/35 md:mask-l-from-84%",
        )}
      >
        <Image
          src={manRow}
          alt="A man pulling a cable row in the gym"
          fill
          sizes={MAN_SIZES}
          loading="eager"
          fetchPriority="high"
          className="object-cover object-[50%_20%] md:object-[50%_24%]"
        />
      </div>
      <div className="absolute inset-0 hidden bg-linear-to-r from-landing/92 from-8% via-landing/60 via-36% to-landing/0 to-62% md:block" />
      <div className="absolute inset-0 bg-linear-to-t from-landing from-22% via-landing/70 via-44% to-landing/0 to-68% md:from-landing/90 md:from-0% md:via-landing/35 md:via-34% md:to-58%" />
      <div className="absolute inset-0 bg-linear-to-b from-landing/60 to-landing/0 to-14% md:from-landing/72 md:to-17%" />
    </OpeningLayers>
  );
}

/**
 * The first screen. Words and photo are in the static shell; only the account button and the hours
 * wait for the visit. The buttons sit below the text until `lg` and beside it from there, never by
 * wrapping. "See plans" is static, on the account button's row from 360 px and below it on narrower ones.
 */
export function Opening() {
  return (
    <div className="relative isolate flex min-h-[clamp(640px,100svh,1100px)] flex-col justify-end pt-21 pb-14 md:min-h-[clamp(500px,100svh,1100px)] md:pb-11">
      <OpeningPhoto />
      <LandingContainer>
        <DisplayTitle as="h1" size="hero">
          <span className="block pt-[.04em] whitespace-nowrap">Train today.</span>{" "}
          <span className="block pt-[.04em] whitespace-nowrap">First day free.</span>
        </DisplayTitle>
        <div className="mt-[clamp(12px,2svh,26px)] flex flex-col gap-4.5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <p className="max-w-112.5 text-[clamp(16px,1.4vw,19px)] leading-normal text-pretty md:max-[60rem]:max-w-88">
            Create an account, start your Gym Trial and train until we close. No payment needed, one free day per
            person.
          </p>
          <div className="flex flex-wrap items-start gap-2.5">
            <Suspense fallback={<LandingActionsFallback place="opening" />}>
              <LandingActions place="opening" />
            </Suspense>
            <SectionLink section="plans" className={SECOND_BUTTON}>
              See plans
            </SectionLink>
          </div>
        </div>
        <Suspense fallback={<OpeningHoursFallback />}>
          <OpeningHours />
        </Suspense>
      </LandingContainer>
    </div>
  );
}
