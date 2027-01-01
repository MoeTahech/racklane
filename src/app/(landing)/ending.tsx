import { Suspense } from "react";
import { DisplayTitle } from "@/components/display-title";
import { LightLanes } from "@/components/lanes/light-lanes";
import { PauseButton } from "@/components/lanes/pause-button";
import { LogoMark } from "@/components/layout/logo-mark";
import { HOW_TO_JOIN } from "@/components/layout/nav";
import { APP_NAME } from "@/lib/brand";
import { LandingActions, LandingActionsFallback } from "./landing-actions";
import { LandingContainer } from "./landing-container";
import { Entrance } from "./landing-motion";

const STEPS = [
  { title: "Create your account", text: "Sign up with your email and confirm it." },
  { title: "Try the gym", text: "Start your free Gym Trial and train until closing." },
  { title: "Join at the front desk", text: "Choose a plan, pay there, and see it in your account." },
];

/** The last section: the mark, the three steps to join, and the account button once more. */
export function Ending() {
  return (
    <section
      id="join"
      aria-labelledby="join-title"
      className="relative isolate overflow-hidden pt-[clamp(80px,10vw,150px)] pb-[clamp(56px,7vw,96px)] text-center"
    >
      <LightLanes shape="ending" className="-z-10" />
      {/* Keeps the lanes dark enough behind the words. */}
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-landing/96 from-30% via-landing/46 via-80% to-landing/0 md:from-landing/90 md:from-5% md:via-landing/54 md:via-55%" />
      <LandingContainer>
        <Entrance>
          <LogoMark label={APP_NAME} className="mx-auto mb-[clamp(24px,3.4vw,44px)] h-[clamp(120px,17vw,220px)]" />
        </Entrance>
        {/* Not the section: from its top, the mark would push the steps and the button out of a low window. */}
        <div id={HOW_TO_JOIN.section} tabIndex={-1} className="scroll-mt-21 outline-none">
          <Entrance>
            <DisplayTitle as="h2" size="ending" id="join-title">
              Built for athletes
            </DisplayTitle>
          </Entrance>
          <Entrance className="mt-[clamp(36px,5vw,68px)] mb-[clamp(32px,4vw,52px)]">
            <ol className="grid gap-[clamp(18px,3vw,36px)] text-left md:grid-cols-3">
              {STEPS.map((step) => (
                <li key={step.title} className="border-t-3 border-primary pt-4">
                  <DisplayTitle as="h3" size="item">
                    {step.title}
                  </DisplayTitle>
                  <p className="mt-2">{step.text}</p>
                </li>
              ))}
            </ol>
          </Entrance>
        </div>
        <Entrance>
          <Suspense fallback={<LandingActionsFallback place="ending" />}>
            <LandingActions place="ending" />
          </Suspense>
        </Entrance>
      </LandingContainer>
      <PauseButton look="landing" />
    </section>
  );
}
