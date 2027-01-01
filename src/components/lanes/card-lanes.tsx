"use client";

import Image from "next/image";
import lanes from "@/components/photos/lanes.webp";
import { cn } from "@/lib/utils";
import { LightLanes } from "./light-lanes";
import { useMotionAllowed } from "./use-motion-allowed";

/**
 * The light lanes on the membership card, decoration only. A still picture until the script runs and with reduced motion, then
 * the moving ones in its place. One mask dims both behind the card's text. Forced colours and paper have neither.
 */
export function CardLanes({ tone }: { tone: "warm" | "cold" }) {
  const moves = useMotionAllowed();
  return (
    <div
      data-slot="card-lanes"
      // Dimmed below `md`, where the days left reach the lanes.
      className="absolute inset-0 -z-10 mask-pass-lanes opacity-55 mix-blend-screen md:opacity-100 forced-colors:hidden print:hidden"
    >
      {moves ? <LightLanes shape="card" palette={`pass-${tone}`} className="peer" /> : null}
      <Image
        src={lanes}
        alt=""
        fill
        sizes="62rem"
        className={cn(
          "object-cover object-right transition-opacity duration-300 peer-data-drawn:opacity-0",
          tone === "cold" && "brightness-115 hue-rotate-185 saturate-90",
        )}
      />
    </div>
  );
}
