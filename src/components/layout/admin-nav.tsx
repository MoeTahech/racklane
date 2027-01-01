"use client";

import { ChevronRightIcon } from "lucide-react";
import { Suspense, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { adminMenuCookie, MENU_WIDE_QUERY, type AdminMenuChoice } from "./admin-menu";
import { ADMIN_NAV_GROUPS, menuFoldClass, type NavBadges } from "./nav";
import { NavLinks } from "./nav-links";
import { NavLinksFallback } from "./nav-links-fallback";

/**
 * The choice made since the page was loaded. The layout isn't rendered again on navigation, and a copy of it that was
 * loaded before the choice has the old cookie, so this one wins over what the server read.
 */
let chosenHere: AdminMenuChoice | null = null;

function subscribeToWidth(onChange: () => void): () => void {
  const query = window.matchMedia(MENU_WIDE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the window is wide enough for the words; null until the script runs, since the server can't know. */
function useWideWindow(): boolean | null {
  return useSyncExternalStore<boolean | null>(
    subscribeToWidth,
    () => window.matchMedia(MENU_WIDE_QUERY).matches,
    () => null,
  );
}

/**
 * The admin menu beside the page, from `md` up: a floating panel with a labelled list for each group, which stays 12 px from
 * the window's top while the page scrolls. The round button on its edge shrinks it to icons, each with its name for screen readers and in a tooltip, and keeps that in a cookie (`stored`). Without a
 * choice the window's width decides, in CSS alone (`menu-icons`), so the first paint is right either way.
 */
export function AdminNav({ stored = null, badges }: { stored?: AdminMenuChoice | null; badges?: NavBadges }) {
  const [choice, setChoice] = useState(() => chosenHere ?? stored);
  const wide = useWideWindow();
  const full = choice ? choice === "full" : wide;

  function toggle() {
    const next = full ? "icons" : "full";
    chosenHere = next;
    setChoice(next);
    document.cookie = adminMenuCookie(next);
  }

  return (
    <nav
      aria-label="Admin"
      data-menu={choice ?? "auto"}
      className="box-content hidden w-47.5 pt-2.5 pb-6 pl-4 transition-[width] duration-200 menu-icons:w-15 md:block print:hidden"
    >
      {/* No height of its own, so the lists start beside the button; it lies on the panel's edge, clear of the page. */}
      <div className="sticky top-3 z-10 flex h-0 items-start justify-end">
        <button type="button" aria-label="Full menu" aria-expanded={full ?? undefined} onClick={toggle} className={menuFoldClass}>
          <ChevronRightIcon aria-hidden strokeWidth={2.6} className="size-4 rotate-180 menu-icons:rotate-0" />
        </button>
      </div>
      {/* Focused links stop below the button when a low window scrolls the menu. */}
      <div className="sticky top-3 flex max-h-[calc(100dvh-1.5rem)] scroll-pt-11 flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-[22px] border border-border bg-card/82 px-2.5 py-3 menu-icons:gap-2.5">
        {ADMIN_NAV_GROUPS.map(({ id, label, items }, index) => (
          <div key={id}>
            <p
              id={`admin-nav-${id}`}
              className={cn(
                "h-6 px-2.5 text-[0.8125rem] leading-5 font-semibold whitespace-nowrap text-muted-foreground",
                // Shrunk, a line stands for the group's name; the first group starts below the button.
                index > 0 && "menu-icons:mx-2 menu-icons:mb-2.5 menu-icons:h-0 menu-icons:border-t menu-icons:border-border",
              )}
            >
              <span className="menu-icons:sr-only">{label}</span>
            </p>
            <ul aria-labelledby={`admin-nav-${id}`} className="flex flex-col gap-0.5">
              <Suspense fallback={<NavLinksFallback items={items} variant="sidebar" withIcons asListItems />}>
                <NavLinks items={items} variant="sidebar" withIcons asListItems badges={badges} tooltips={full === false} />
              </Suspense>
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
