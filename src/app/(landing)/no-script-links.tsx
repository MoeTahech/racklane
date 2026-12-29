import { LandingLinks } from "@/components/layout/signed-out-links";

/**
 * The header's links for visitors without JavaScript, for whom the header's account part never arrives.
 * In the page, not in the header: React sends anything larger than 500 bytes in a `<Suspense>` boundary by
 * script, and the shared header can only know the page inside one. It lies over the bar's right end.
 */
export function NoScriptLinks() {
  return (
    <noscript>
      <div className="pointer-events-none absolute inset-x-0 top-5 z-30 px-[clamp(10px,2vw,24px)]">
        <div className="mx-auto flex max-w-300 justify-end px-2 *:pointer-events-auto">
          <LandingLinks />
        </div>
      </div>
    </noscript>
  );
}
