import "server-only";
import { unstable_rethrow } from "next/navigation";
import { isAuthError } from "@/lib/auth/guards";

/**
 * The result of `load`, or null when it fails, for a part of a page the rest works without. A failure logs `message`
 * with the error's name only. A visitor who lost access meanwhile is no failure: null, without a log line. Next's own
 * errors (redirects, not found, prerendering) go on.
 */
export async function loadOrNull<T>(message: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    unstable_rethrow(error);
    if (!isAuthError(error)) console.error(message, { name: error instanceof Error ? error.name : typeof error });
    return null;
  }
}
