"use client";

import Image, { type StaticImageData } from "next/image";
import { useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { DisplayTitle } from "@/components/display-title";
import { MOTION_QUERY } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { CouplesCard, DaysLeftCard, FreezeCard, ReceiptCard } from "./example-cards";
import { LandingContainer } from "./landing-container";
import s1 from "./photos/s1.webp";
import s2 from "./photos/s2.webp";
import s3 from "./photos/s3.webp";
import s4 from "./photos/s4.webp";
import {
  canPin,
  PIN_SCRIPT,
  stepAt,
  stepFill,
  stepOffset,
  storyProgress,
  WIDE_QUERY,
} from "./story-pin";

type Step = {
  title: string;
  text: string;
  photo: StaticImageData;
  /** The part of the photo that stays in the tall frame. */
  position: string;
  sizes: string;
};

/** `object-cover` fills the frame's height, so a photo is drawn 1.5 times as wide as the frame is high. */
const PHOTO_SIZES = "(min-width: 48rem) max(720px, min(150vh - 195px, 990px)), max(630px, 150vh - 504px)";

/** A portrait photo is drawn as wide as the frame, or two thirds of its height where the frame is taller. */
const PORTRAIT_SIZES =
  "(min-width: 48rem) max(min(42.5vw, 510px), min(67vh - 87px, 440px)), max(100vw - 36px, 67vh - 224px)";

const STEPS: Step[] = [
  {
    title: "Know where you stand",
    text: "See the days you have left and your last day, on any phone. We email you before your membership ends.",
    photo: s1,
    position: "object-[50%_30%]",
    sizes: PORTRAIT_SIZES,
  },
  {
    title: "Life happens. Freeze it",
    text: "Ask for a freeze from your account. Once we approve it, those days are added to the end.",
    photo: s2,
    position: "object-[50%_12%]",
    sizes: PORTRAIT_SIZES,
  },
  {
    title: "Train together",
    text: "On a Couples plan, invite your partner by email. You each get your own account.",
    photo: s3,
    position: "object-[28%_50%]",
    sizes: PHOTO_SIZES,
  },
  {
    title: "Every receipt, kept",
    text: "Each payment is listed in your account, with a receipt you can open and print.",
    photo: s4,
    position: "object-[46%_0]",
    sizes: PHOTO_SIZES,
  },
];

/** The distance the section scrolls while its view stays in place. */
function travelOf(section: HTMLElement, view: HTMLElement): number {
  return section.offsetHeight - view.offsetHeight;
}

/**
 * Four steps, each with a heading, a text, a photo and an example card. As the server sends it, it is a
 * plain list, and stays one in low windows, with reduced motion and without JavaScript. Else the section
 * gets `data-pinned`: the same elements then share one view that stays in place while the page scrolls
 * through the steps (the `pinned:` classes). Nothing is hidden from screen readers in either form.
 *
 * `PIN_SCRIPT` sets the attribute while the page is parsed. React doesn't render it, so hydration leaves
 * it alone, and the effect below keeps it up to date.
 */
export function StorySteps({ receiptAmount }: { receiptAmount: ReactNode }) {
  const section = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [pinned, setPinned] = useState(false);
  const [active, setActive] = useState(0);
  const leftWindow = useRef(false);

  // Layout effects: a route that comes back, or is opened with a link, has its height before it is scrolled.
  useLayoutEffect(() => {
    const [root, smallViewport] = [section.current, probe.current];
    if (!root || !smallViewport) return;
    const motion = matchMedia(MOTION_QUERY);
    const wide = matchMedia(WIDE_QUERY);

    function decide() {
      const next = canPin({
        motionAllowed: motion.matches,
        wide: wide.matches,
        smallHeight: smallViewport!.offsetHeight,
      });
      root!.toggleAttribute("data-pinned", next);
      setPinned(next);
    }

    decide();
    const size = new ResizeObserver(decide);
    size.observe(smallViewport);
    motion.addEventListener("change", decide);
    wide.addEventListener("change", decide);
    return () => {
      size.disconnect();
      motion.removeEventListener("change", decide);
      wide.removeEventListener("change", decide);
    };
  }, []);

  useLayoutEffect(() => {
    const [root, box] = [section.current, view.current];
    if (!pinned || !root || !box) return;

    function follow() {
      const progress = storyProgress(root!.getBoundingClientRect().top, travelOf(root!, box!));
      setActive(stepAt(progress));
      root!.querySelectorAll<HTMLElement>("[data-step]").forEach((step, index) => {
        step.style.setProperty("--fill", stepFill(progress, index).toFixed(3));
      });
    }

    follow();
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [pinned]);

  function showStep(index: number, behavior: ScrollBehavior) {
    const [root, box] = [section.current, view.current];
    if (!root || !box) return;
    const top = root.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + stepOffset(index, travelOf(root, box)), behavior });
  }

  /** Not when the window itself gets focus back: the visitor may have scrolled on since. */
  function showFocusedStep(event: FocusEvent<HTMLElement>, index: number) {
    const returned = leftWindow.current;
    leftWindow.current = false;
    if (!returned && event.currentTarget.matches(":focus-visible")) showStep(index, "instant");
  }

  const cards = [
    <DaysLeftCard key="days" />,
    <FreezeCard key="freeze" />,
    <CouplesCard key="couples" />,
    <ReceiptCard key="receipt" amount={receiptAmount} />,
  ];

  return (
    <section
      ref={section}
      id="membership"
      aria-labelledby="membership-title"
      tabIndex={-1}
      suppressHydrationWarning
      className="relative scroll-mt-21 outline-none pinned:h-[340svh] pinned:scroll-mt-0 pinned:md:h-[360svh]"
    >
      <span
        ref={probe}
        data-slot="story-probe"
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 h-svh w-0"
      />
      {/* Runs only from the server's HTML. As plain text on the client, where React would warn about it. */}
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: PIN_SCRIPT }}
      />
      {/* While pinned, the space at the top is for the header's bar. */}
      <div
        ref={view}
        className="isolate pinned:sticky pinned:top-0 pinned:grid pinned:h-svh pinned:pt-19 pinned:pb-21 pinned:[overflow-anchor:none] pinned:md:items-center pinned:md:pt-18.5 pinned:md:pb-0"
      >
        <LandingContainer>
          <DisplayTitle
            as="h2"
            size="section"
            id="membership-title"
            className="mb-[clamp(22px,3vw,38px)] pinned:sr-only"
          >
            Your membership
          </DisplayTitle>
          <ol className="grid gap-13 [--column-gap:clamp(28px,5vw,80px)] [--photo-column:calc((100%-var(--column-gap))*1.35/2.35)] pinned:relative pinned:h-full pinned:grid-rows-[minmax(0,1fr)_auto] pinned:gap-3.5 pinned:md:h-[min(100svh-130px,660px)] pinned:md:grid-rows-none pinned:md:content-center pinned:md:gap-1 pinned:md:pl-[calc(var(--photo-column)+var(--column-gap))]">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                data-step
                data-active={index === active ? "" : undefined}
                className="grid gap-5 md:grid-cols-[1.35fr_1fr] md:items-center md:gap-x-(--column-gap) pinned:col-start-1 pinned:row-span-2 pinned:row-start-1 pinned:grid-rows-subgrid pinned:gap-y-3.5 pinned:md:col-auto pinned:md:row-auto pinned:md:block"
              >
                {/* Above the card, whose shadow would darken the words. */}
                <div className="relative z-40 pinned:transition-opacity pinned:duration-400 max-md:pinned-closed:pointer-events-none max-md:pinned-closed:opacity-0">
                  <DisplayTitle
                    as="h3"
                    size="step"
                    className="pinned:transition-[font-size] pinned:duration-500 pinned:ease-[cubic-bezier(.2,.8,.2,1)]"
                  >
                    {pinned ? (
                      <button
                        type="button"
                        aria-current={index === active ? "step" : undefined}
                        onClick={() => showStep(index, "auto")}
                        onFocus={(event) => showFocusedStep(event, index)}
                        onBlur={(event) => {
                          leftWindow.current = document.activeElement === event.currentTarget;
                        }}
                        className={cn(
                          STEP_TITLE,
                          "w-full cursor-pointer rounded-md text-left [text-transform:inherit] pinned-closed:hover:text-landing-foreground",
                        )}
                      >
                        {step.title}
                      </button>
                    ) : (
                      <span className={STEP_TITLE}>{step.title}</span>
                    )}
                  </DisplayTitle>
                  <p className="text-[17px] leading-normal text-landing-muted pinned:md:grid pinned:md:grid-rows-[1fr] pinned:md:transition-[grid-template-rows] pinned:md:duration-500 pinned:md:ease-[cubic-bezier(.2,.8,.2,1)] md:pinned-closed:grid-rows-[0fr]">
                    <span className="block max-w-107.5 pinned:md:min-h-0 pinned:md:overflow-hidden">
                      <span className="block text-pretty pinned:pb-1.5">{step.text}</span>
                    </span>
                  </p>
                  <span
                    aria-hidden
                    className="mt-1 hidden h-0.75 skew-x-45 bg-[linear-gradient(90deg,var(--primary)_calc(var(--fill,0)*100%),var(--landing-border)_0)] pinned:block pinned:md:mb-2"
                  />
                </div>
                <div className="relative order-first h-[max(280px,min(100vw,420px,85svh))] md:h-[clamp(300px,40vw,480px)] pinned:h-auto pinned:md:absolute pinned:md:inset-y-0 pinned:md:left-0 pinned:md:w-(--photo-column)">
                  <div
                    className={cn(
                      "absolute inset-x-0 top-0 bottom-6.5 overflow-hidden rounded-3xl bg-landing-surface md:right-[15%] md:bottom-0",
                      // The new photo fades in over the last one, which stays until it is covered.
                      "pinned:z-10 pinned:transition-opacity pinned:duration-800 pinned-closed:z-0 pinned-closed:opacity-0 pinned-closed:delay-800 pinned-closed:duration-0",
                    )}
                  >
                    <Image
                      src={step.photo}
                      alt=""
                      fill
                      sizes={step.sizes}
                      className={cn(
                        "object-cover pinned:transition-[scale] pinned:duration-1600 pinned:ease-[cubic-bezier(.2,.8,.2,1)] pinned-closed:scale-112 pinned-closed:delay-800 pinned-closed:duration-0",
                        step.position,
                      )}
                    />
                  </div>
                  <div className="absolute right-3 bottom-0 w-[min(100%-24px,320px)] md:right-0 md:bottom-[6%] md:w-[clamp(258px,28vw,350px)] pinned:z-30 pinned:transition-opacity pinned:duration-350 pinned-closed:z-20 pinned-closed:opacity-0 pinned-closed:delay-350 pinned-closed:duration-0">
                    {cards[index]}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </LandingContainer>
      </div>
    </section>
  );
}

/** The same box for the plain heading and the button, so nothing moves when the script takes over. */
const STEP_TITLE =
  "block pb-1.5 pinned:transition-colors pinned:duration-300 pinned:md:pt-2.5 pinned-closed:text-landing-muted/75";
