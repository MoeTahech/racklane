import { Suspense } from "react";
import { DisplayTitle } from "@/components/display-title";
import { LogoMark } from "@/components/layout/logo-mark";
import { APP_NAME } from "@/lib/brand";
import { LandingActions, LandingActionsFallback } from "./landing-actions";
import { LandingContainer } from "./landing-container";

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
      className="pt-[clamp(80px,10vw,150px)] pb-[clamp(56px,7vw,96px)] text-center"
    >
      <LandingContainer>
        <LogoMark label={APP_NAME} className="mx-auto mb-[clamp(24px,3.4vw,44px)] h-[clamp(120px,17vw,220px)]" />
        <DisplayTitle as="h2" size="ending" id="join-title">
          Built for athletes
        </DisplayTitle>
        <ol className="mt-[clamp(36px,5vw,68px)] mb-[clamp(32px,4vw,52px)] grid gap-[clamp(18px,3vw,36px)] text-left md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.title} className="border-t-3 border-primary pt-4">
              <DisplayTitle as="h3" size="item">
                {step.title}
              </DisplayTitle>
              <p className="mt-2">{step.text}</p>
            </li>
          ))}
        </ol>
        <Suspense fallback={<LandingActionsFallback place="ending" />}>
          <LandingActions place="ending" />
        </Suspense>
      </LandingContainer>
    </section>
  );
}
