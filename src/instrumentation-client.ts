import { z } from "zod";
import { reportNavigationStart } from "@/lib/navigation-start";

// The CSP has no 'unsafe-eval' in production. Zod would otherwise probe `Function("")` on its first
// object parse, which the browser reports as a CSP violation before Zod falls back.
z.config({ jitless: true });

export function onRouterTransitionStart(url: string): void {
  reportNavigationStart(url);
}
