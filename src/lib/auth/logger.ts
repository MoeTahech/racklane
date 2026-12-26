import "server-only";
import type { BetterAuthOptions } from "better-auth";

type Log = NonNullable<NonNullable<BetterAuthOptions["logger"]>["log"]>;

export const LOG_MESSAGE_MAX_LENGTH = 500;

/** Control characters, and the Unicode line and paragraph separators, which some log viewers break lines at. */
const CONTROL_CHARACTERS = /[\p{Cc}\p{Zl}\p{Zp}]/gu;

function clean(text: string): string {
  return text.replace(CONTROL_CHARACTERS, "").slice(0, LOG_MESSAGE_MAX_LENGTH);
}

/**
 * Better Auth writes text from the request into its messages (a refused `callbackURL`, for example),
 * so a line break could forge a log line and a long value could flood the log.
 */
export const logBetterAuth: Log = (level, message, ...details) => {
  console[level](
    `[Better Auth] ${clean(String(message))}`,
    ...details.map((detail: unknown) => (typeof detail === "string" ? clean(detail) : detail)),
  );
};
