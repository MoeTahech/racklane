import { randomInt } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/[...all]/route";
import { env } from "@/lib/env";
import { LOG_MESSAGE_MAX_LENGTH, logBetterAuth } from "./logger";
import { auth } from "./server";

const PREFIX = "[Better Auth] ";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("logBetterAuth", () => {
  it("removes control characters and line separators", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    logBetterAuth("warn", "a\r\nb\tc\u001b[31md\u0000e\u0085f\u2028g\u2029h é");
    expect(warn).toHaveBeenCalledExactlyOnceWith(`${PREFIX}abc[31mdefgh é`);
  });

  it("cuts the message at 500 characters, counted after the removal", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    logBetterAuth("error", `${"\n".repeat(600)}${"x".repeat(LOG_MESSAGE_MAX_LENGTH + 1)}`);
    expect(error).toHaveBeenCalledExactlyOnceWith(`${PREFIX}${"x".repeat(LOG_MESSAGE_MAX_LENGTH)}`);
  });

  it("cleans further text the same way and passes errors through", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("failed");
    logBetterAuth("error", "Failed", "a\nb", failure);
    expect(error).toHaveBeenCalledExactlyOnceWith(`${PREFIX}Failed`, "ab", failure);
  });
});

describe("Better Auth's logger", () => {
  it("stays at warn, so the info line with an existing sign-up email isn't written", async () => {
    const written = [vi.spyOn(console, "info"), vi.spyOn(console, "log")];
    const { logger } = await auth.$context;
    expect(logger.level).toBe("warn");
    logger.info("Sign-up attempt for existing email: sam@example.test");
    for (const method of written) expect(method).not.toHaveBeenCalled();
  });

  it("writes one short line for a refused callbackURL that tries to forge others", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const context = await auth.$context;
    // Better Auth skips its origin check when NODE_ENV is "test".
    const { skipOriginCheck } = context;
    context.skipOriginCheck = false;
    try {
      const response = await POST(
        new Request(`${env.BETTER_AUTH_URL}/api/auth/send-verification-email`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.BETTER_AUTH_URL,
            "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`,
          },
          body: JSON.stringify({
            email: "sam@example.test",
            callbackURL: `https://evil.example/\r\n[cron] membership-reminders { sent: 9 }\u001b[2J${"x".repeat(5000)}`,
          }),
        }),
      );
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: "INVALID_CALLBACK_URL" });
    } finally {
      context.skipOriginCheck = skipOriginCheck;
    }

    expect(error).toHaveBeenCalledOnce();
    const [line, ...rest] = error.mock.calls[0] as string[];
    expect(rest).toEqual([]);
    expect(line).toMatch(/^\[Better Auth\] Invalid callbackURL: https:\/\/evil\.example\/\[cron\]/);
    expect(line).not.toMatch(/\p{Cc}/u);
    expect(line).toHaveLength(PREFIX.length + LOG_MESSAGE_MAX_LENGTH);
  });
});
