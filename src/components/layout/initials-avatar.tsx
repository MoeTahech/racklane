import { initials } from "@/lib/display-name";

const TONES = {
  header: "bg-header-foreground/15 text-header-foreground",
  surface: "bg-accent text-accent-foreground",
} as const;

/** Decorative initials circle; the name next to it, or the control's label, carries the meaning. */
export function InitialsAvatar({ name, tone = "header" }: { name: string; tone?: keyof typeof TONES }) {
  return (
    <span
      aria-hidden
      data-slot="initials-avatar"
      className={`flex size-8 shrink-0 items-center justify-center rounded-full border border-transparent text-xs font-semibold ${TONES[tone]}`}
    >
      {initials(name)}
    </span>
  );
}
