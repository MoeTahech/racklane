import { MAIN_CONTENT_ID } from "@/components/main";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** First Tab stop on every page: hidden above the viewport until focused, then jumps to `Main`. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      data-slot="skip-link"
      className={cn(buttonVariants(), "fixed top-2 left-4 z-50 -translate-y-16 focus:translate-y-0")}
    >
      Skip to content
    </a>
  );
}
