import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * How a status looks. Bright ones ask for a look (`ice`, `problem`, `waiting`), grey ones are fine
 * (`good`) or over (`over`, `stopped`, `refunded`).
 */
export type StatusTone = "good" | "ice" | "problem" | "waiting" | "over" | "stopped" | "refunded";

const LINE = { fill: "none", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A disc in the sign's colour with a mark in it, in the label's background colour (`mark`). */
function Disc({ mark, d }: { mark: string; d: string }) {
  return (
    <>
      <circle cx="8" cy="8" r="7.5" fill="currentColor" />
      <path {...LINE} data-part="mark" className={mark} d={d} />
    </>
  );
}

const SIGNS: Record<StatusTone, { color?: string; shape: ReactNode }> = {
  good: { color: "text-status-good-sign", shape: <Disc mark="stroke-status-good" d="m4.9 8.2 2.2 2.2 4-4.6" /> },
  ice: { shape: <path fill="currentColor" d="M4 3h2.6v10H4zM9.4 3H12v10H9.4z" /> },
  problem: { shape: <Disc mark="stroke-status-problem" d="M8 4.2v4.4M8 11.7v.1" /> },
  waiting: {
    shape: (
      <g {...LINE} stroke="currentColor">
        <circle cx="8" cy="8" r="6.6" />
        <path d="M8 4.4V8l2.4 1.5" />
      </g>
    ),
  },
  over: { color: "text-status-over-sign", shape: <Disc mark="stroke-status-over" d="m5.7 5.7 4.6 4.6M10.3 5.7l-4.6 4.6" /> },
  stopped: { color: "text-status-over-sign", shape: <Disc mark="stroke-status-over" d="M5 8h6" /> },
  refunded: {
    color: "text-status-refunded-sign",
    shape: <path {...LINE} stroke="currentColor" d="M5.4 3.2l-3 3 3 3M2.8 6.2h7.4a3.3 3.3 0 0 1 0 6.6H7.4" />,
  },
};

/** The small sign in front of a status label's word. Decorative: the word carries the meaning. */
export function StatusSign({ tone }: { tone: StatusTone }) {
  const { color, shape } = SIGNS[tone];
  return (
    <svg aria-hidden data-slot="status-sign" viewBox="0 0 16 16" className={cn("size-4 shrink-0", color)}>
      {shape}
    </svg>
  );
}
