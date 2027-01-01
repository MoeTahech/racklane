import { initials } from "@/lib/display-name";

const TONES = {
  header: "bg-header-foreground/15 text-header-foreground",
  surface: "bg-accent text-accent-foreground",
  brand: "bg-primary text-primary-foreground",
} as const;

const SIZES = {
  default: { box: "size-8", text: "text-xs" },
  lg: { box: "size-10 compact:size-8.5", text: "text-sm compact:text-[0.78125rem]" },
  xl: { box: "size-12.5 sm:size-14 compact:size-11", text: "text-lg compact:text-base" },
  "2xl": { box: "size-17", text: "display-figure text-[1.9375rem] leading-none" },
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
