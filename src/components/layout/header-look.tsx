"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { HOME_HREF } from "./nav";

/**
 * How far the page scrolls, in px, before the bar is filled, and before it shrinks. The photo's shade
 * scrolls away with the photo, so a bar without its own fill would soon have the man's face behind its text.
 */
const FILL_AFTER = 8;
const SHRINK_AFTER = 60;

export type HeaderLookName = "top" | "filled" | "scrolled";

export function headerLook(scrollY: number): HeaderLookName {
  if (scrollY > SHRINK_AFTER) return "scrolled";
  return scrollY > FILL_AFTER ? "filled" : "top";
}

/**
 * What the effect below does, from the moment the page is parsed until the effect has taken over: the bar has
 * its final place and look before React runs. On every frame, not on scroll: Chrome draws a restored scroll
 * position one frame before it sends the event. Keep it short: React sends a `<Suspense>` boundary of more
 * than 500 bytes after the page, and the header would first be drawn without its look.
 */
export const HEADER_LOOK_SCRIPT = `{const m=document.currentScript.previousElementSibling,f=()=>{m.dataset.headerLook=scrollY>${SHRINK_AFTER}?"scrolled":scrollY>${FILL_AFTER}?"filled":"top";if(m.isConnected&&!("live"in m.dataset))requestAnimationFrame(f)};m.dataset.fixed="";f()}`;

/**
 * Gives the header its landing look, only on `/`: `globals.css` styles a header that holds this marker, so
 * other pages keep their markup and classes. Without JavaScript the bar stays at the top of the page;
 * `data-fixed` keeps it on screen. `usePathname` suspends under dynamic params, so render inside `<Suspense>`.
 */
export function HeaderLook() {
  return usePathname() === HOME_HREF ? <Marker /> : null;
}

function Marker() {
  const marker = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = marker.current;
    if (!element) return;

    function follow() {
      element!.dataset.headerLook = headerLook(window.scrollY);
    }

    element.dataset.fixed = "";
    follow();
    window.addEventListener("scroll", follow, { passive: true });

    // Back restores the scroll position after this effect. The bar only animates once that has been drawn.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        element.dataset.live = "";
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", follow);
      delete element.dataset.live;
    };
  }, []);

  return (
    <>
      <span ref={marker} hidden data-header-look="top" suppressHydrationWarning />
      {/* Runs only from the server's HTML. As plain text on the client, where React would warn about it. */}
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: HEADER_LOOK_SCRIPT }}
      />
    </>
  );
}
