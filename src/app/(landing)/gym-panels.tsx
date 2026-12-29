"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DisplayTitle } from "@/components/display-title";
import { cn } from "@/lib/utils";
import { LandingContainer } from "./landing-container";
import { Entrance } from "./landing-motion";
import barbells from "./photos/barbells.webp";
import cardio from "./photos/cardio.webp";
import classes from "./photos/classes.webp";
import dumbbells from "./photos/dumbbells.webp";
import machines from "./photos/machines.webp";

type Panel = {
  title: string;
  text: string;
  photo: StaticImageData;
  /** The part of the photo that stays in view, if not the middle. */
  position?: string;
};

const PANELS: Panel[] = [
  { title: "Dumbbells", text: "Light to heavy, all in one row.", photo: dumbbells },
  { title: "Machines", text: "Guided weights when you want control.", photo: machines },
  { title: "Cardio", text: "Treadmills by the window.", photo: cardio },
  { title: "Barbells", text: "Squat, press and pull.", photo: barbells },
  { title: "Classes", text: "Train in a group, led by a coach.", photo: classes, position: "object-[12%_50%]" },
];

/**
 * The width a photo is drawn at. `object-cover` fills the panel's height, so from `md` it is 1.5 times
 * the row's height (and the closed panels' scale), but at least the open panel's width, 489 px at most.
 */
const PHOTO_SIZES = "(min-width: 48rem) clamp(489px, 89vh, 827px), 600px";

/**
 * What the open panel has room for, also while closed, so no text wraps anew as a panel opens. Each text
 * fits on one line there from 768 px, which keeps the closed titles at one height.
 */
const TEXT_WIDTH = "md:w-[min(380px,(100cqw-40px)*3.4/7.4-20px)]";

const subscribeToNothing = () => () => {};

/** False on the server and while hydrating, so without JavaScript nothing is hidden. */
function useScriptRuns(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}

/**
 * Five photo buttons, one open at a time. From `md` the open one is wide and only its text is seen; the
 * others keep theirs for screen readers. Below that they are a swipe row with every text in view, and
 * without JavaScript five equal panels, also with every text.
 */
export function GymPanels() {
  const [open, setOpen] = useState(0);
  const scriptRuns = useScriptRuns();
  const row = useRef<HTMLDivElement>(null);

  // A panel focused before the script ran sent its focus event to nobody.
  useEffect(() => {
    const focused = [...(row.current?.children ?? [])].findIndex((panel) => panel === document.activeElement);
    if (focused !== -1) setOpen(focused);
  }, []);

  return (
    <section
      id="gym"
      aria-labelledby="gym-title"
      tabIndex={-1}
      className="scroll-mt-21 py-[clamp(64px,8vw,120px)] outline-none"
    >
      <LandingContainer>
        <Entrance>
          <DisplayTitle as="h2" size="section" id="gym-title">
            Pick your spot
          </DisplayTitle>
          <p className="mt-3.5 max-w-120 text-[clamp(16px,1.4vw,19px)] leading-normal text-pretty text-landing-muted">
            Start with whatever you came for.
          </p>
        </Entrance>
        <Entrance className="@container mt-5 md:mt-[clamp(24px,3vw,42px)]">
          {/* A scrolling row clips the focus outline, so below `md` it has 4 px of its own above and below. */}
          <div
            ref={row}
            className="-mx-[clamp(18px,4vw,48px)] -mb-1 flex snap-x snap-mandatory scroll-px-[clamp(18px,4vw,48px)] scroll-py-1 gap-2.5 overflow-x-auto scroll-smooth px-[clamp(18px,4vw,48px)] py-1 [scrollbar-width:none] md:mx-0 md:mb-0 md:h-[clamp(300px,56svh,520px)] md:overflow-visible md:p-0"
          >
            {PANELS.map((panel, index) => (
              <PanelButton
                key={panel.title}
                panel={panel}
                pressed={index === open}
                scriptRuns={scriptRuns}
                onOpen={() => setOpen(index)}
              />
            ))}
          </div>
        </Entrance>
      </LandingContainer>
    </section>
  );
}

/**
 * Swipes the row to a focused panel. A panel that only peeks in counts as visible, so the browser leaves
 * it there. Scrolls the row alone, never the page; from `md` there is nothing to scroll.
 */
function showInRow(button: HTMLElement) {
  const row = button.parentElement;
  const first = row?.firstElementChild;
  if (!row || !(first instanceof HTMLElement)) return;
  row.scrollTo({ left: button.offsetLeft - first.offsetLeft });
}

type PanelButtonProps = { panel: Panel; pressed: boolean; scriptRuns: boolean; onOpen: () => void };

function PanelButton({ panel, pressed, scriptRuns, onOpen }: PanelButtonProps) {
  const wide = scriptRuns && pressed;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onOpen}
      onFocus={(event) => {
        onOpen();
        showInRow(event.currentTarget);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onOpen();
      }}
      className={cn(
        "relative h-100 w-[min(74vw,380px)] shrink-0 cursor-pointer snap-start overflow-hidden rounded-3xl bg-landing-surface text-left transition-[flex-grow] duration-900 ease-[cubic-bezier(.2,.8,.2,1)] md:h-auto md:w-auto md:shrink md:basis-0",
        wide ? "md:grow-[3.4]" : "md:grow",
      )}
    >
      <Image
        src={panel.photo}
        alt=""
        fill
        sizes={PHOTO_SIZES}
        className={cn(
          "object-cover transition-[scale,filter] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]",
          panel.position,
          !wide && "md:scale-106 md:brightness-70",
        )}
      />
      <span className="absolute inset-0 bg-linear-to-t from-landing/88 to-landing/0 to-55%" />
      <span
        className={cn("absolute inset-x-4.5 bottom-5 grid gap-1.5 md:inset-x-3.75", scriptRuns && `md:right-auto ${TEXT_WIDTH}`)}
      >
        <DisplayTitle
          as="span"
          size={wide ? "panel-open" : "panel"}
          className="transition-[font-size] duration-600 ease-[cubic-bezier(.2,.8,.2,1)]"
        >
          {panel.title}
        </DisplayTitle>{" "}
        <span
          className={cn(
            "text-[17px] leading-normal transition-[opacity,translate] duration-300 md:text-[clamp(15px,1.9vw,17px)]",
            wide && "motion-safe:delay-250",
            scriptRuns && !pressed && "md:translate-y-2.5 md:opacity-0",
          )}
        >
          {panel.text}
        </span>
      </span>
    </button>
  );
}
