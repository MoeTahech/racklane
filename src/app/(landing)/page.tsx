import type { Metadata } from "next";
import { Main } from "@/components/main";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { Ending } from "./ending";
import { GymPanels } from "./gym-panels";
import { LandingFooter } from "./landing-footer";
import { Opening } from "./opening";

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
      <Main className="flex-1 bg-landing text-landing-foreground">
        <Opening />
        <GymPanels />
        <Ending />
      </Main>
      <LandingFooter />
    </>
  );
}
