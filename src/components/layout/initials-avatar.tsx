import { initials } from "@/lib/display-name";

const TONES = {
  header: "bg-header-foreground/15 text-header-foreground",
  surface: "bg-accent text-accent-foreground",
} as const;

const SIZES = {
  default: { box: "size-8", text: "text-xs" },
  lg: { box: "size-10", text: "text-sm" },
  xl: { box: "size-12.5 sm:size-14", text: "text-lg" },
} as const;

type InitialsAvatarProps = { name: string; tone?: keyof typeof TONES; size?: keyof typeof SIZES };

/** Decorative initials circle; the name next to it, or the control's label, carries the meaning. */
export function InitialsAvatar({ name, tone = "header", size = "default" }: InitialsAvatarProps) {
  return (
    <span
      aria-hidden
      data-slot="initials-avatar"
      className={`flex ${SIZES[size].box} shrink-0 items-center justify-center rounded-full border border-transparent ${SIZES[size].text} font-semibold ${TONES[tone]}`}
    >
      {initials(name)}
    </span>
  );
}
