import type { Metadata } from "next";
import { Main } from "@/components/main";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { Ending } from "./ending";
import { FocusInView } from "./focus-in-view";
import { GymPanels } from "./gym-panels";
import { LandingFooter } from "./landing-footer";
import { PageMotion } from "./landing-motion";
import { MembershipStory } from "./membership-story";
import { NoScriptLinks } from "./no-script-links";
import { Opening } from "./opening";
import { PlansSection } from "./plans-section";

/** The link preview; its image is `opengraph-image.jpg`. The tab keeps the layout's title, the app name. */
export const metadata: Metadata = {
  openGraph: {
    title: "Train today. First day free.",
    description: APP_DESCRIPTION,
    siteName: APP_NAME,
  },
};

export default function Home() {
  return (
    <>
      <NoScriptLinks />
      <PageMotion />
      {/* The scroll margins keep a focused control clear of the header's bar and its outline on screen. */}
      <Main className="flex-1 bg-landing text-landing-foreground [&_:is(a,button,input)]:scroll-mt-21 [&_:is(a,button,input)]:scroll-mb-2">
        <FocusInView>
          <Opening />
          <GymPanels />
          <PlansSection />
          <MembershipStory />
          <Ending />
        </FocusInView>
      </Main>
      <LandingFooter />
    </>
  );
}
