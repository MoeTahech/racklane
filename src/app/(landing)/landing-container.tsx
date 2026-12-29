import type { ReactNode } from "react";

/** The width and side space every part of the landing page shares. */
export function LandingContainer({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-300 px-[clamp(18px,4vw,48px)]">{children}</div>;
}
