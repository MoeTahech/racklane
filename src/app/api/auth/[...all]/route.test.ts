import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { AUTH_HTTP_ENDPOINTS } from "@/lib/auth/http-endpoints";
import { auth } from "@/lib/auth/server";
import { env } from "@/lib/env";
import * as route from "./route";

const KB = 1024;
const METHODS = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"] as const;
type Method = (typeof METHODS)[number];

/** Better Auth itself, which holds its rate limiter too. */
let betterAuth: MockInstance<typeof auth.handler>;

beforeEach(() => {
  betterAuth = vi.spyOn(auth, "handler").mockImplementation(async () => new Response("reached", { status: 200 }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

function send(method: Method, path: string, init: RequestInit = {}): Promise<Response> {
  return route[method](new Request(`${env.BETTER_AUTH_URL}/api/auth${path}`, { method, ...init }));
}

describe("endpoints", () => {
  it.each([...AUTH_HTTP_ENDPOINTS].map((endpoint) => endpoint.replace(":token", "some-token").split(" ") as [Method, string]))(
    "passes %s %s on and answers 404 for its other methods",
    async (allowed, path) => {
      for (const method of METHODS) {
        expect((await send(method, path)).status, method).toBe(method === allowed ? 200 : 404);
      }
      expect(betterAuth).toHaveBeenCalledOnce();
    },
  );

  it.each([
    "/change-password",
    "/change-email",
    "/delete-user",
    "/error",
    "/get-session",
    "/link-social",
    "/list-accounts",
    "/list-sessions",
    "/ok",
    "/reset-password/some-token/more",
    "/revoke-other-sessions",
    "/revoke-session",
    "/revoke-sessions",
    "/sign-in/social",
    "/two-factor/disable",
    "/two-factor/generate-backup-codes",
    "/two-factor/get-totp-uri",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
    "/update-session",
    "/update-user",
    "/verify-password",
    "/no-such-endpoint",
  ])("answers 404 for %s without reaching Better Auth", async (path) => {
    for (const method of METHODS) expect((await send(method, path)).status, method).toBe(404);
    expect(betterAuth).not.toHaveBeenCalled();
  });
});

describe("body size", () => {
  /** A body sent in chunks, as a client that lies about its length would. */
  function sendChunks(chunks: string[], headers: Record<string, string> = {}): Promise<Response> {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    return send("POST", "/sign-in/email", { body, headers, duplex: "half" } as RequestInit);
  }

  it("passes a body of exactly 16 KB on, unchanged, with its headers", async () => {
    const text = "x".repeat(16 * KB);
    const response = await sendChunks([text.slice(0, 5000), text.slice(5000)], { "x-forwarded-for": "10.0.0.1" });

    expect(response.status).toBe(200);
    const [request] = betterAuth.mock.calls[0];
    expect(request.headers.get("x-forwarded-for")).toBe("10.0.0.1");
    expect(await request.text()).toBe(text);
  });

  it.each([
    ["one byte more", ["x".repeat(16 * KB), "x"], {}],
    ["a small Content-Length", ["x".repeat(16 * KB + 1)], { "content-length": "10" }],
    ["fewer characters than bytes", ["é".repeat(8 * KB + 1)], {}],
  ])("answers 413 for %s without reaching Better Auth", async (_name, chunks, headers: Record<string, string>) => {
    expect((await sendChunks(chunks, headers)).status).toBe(413);
    expect(betterAuth).not.toHaveBeenCalled();
  });

  it("stops reading a body that never ends", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += KB;
        controller.enqueue(new Uint8Array(KB));
      },
    });
    const response = await send("POST", "/sign-in/email", { body, duplex: "half" } as RequestInit);
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(32 * KB);
  });
});

describe("Retry-After", () => {
  it("is added to Better Auth's own 429", async () => {
    betterAuth.mockResolvedValue(new Response("{}", { status: 429, headers: { "X-Retry-After": "42" } }));
    const response = await send("POST", "/sign-in/email", { body: "{}" });
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("42");
  });
});
