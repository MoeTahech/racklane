import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { MembershipReminderCounts } from "@/lib/services/memberships/reminders";

const cron = vi.hoisted(() => ({ secret: undefined as string | undefined }));

vi.mock("@/lib/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env")>();
  return {
    ...actual,
    env: {
      ...actual.env,
      get CRON_SECRET() {
        return cron.secret;
      },
    },
  };
});

vi.mock("@/lib/services/memberships/reminders", () => ({ runMembershipReminders: vi.fn() }));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(async () => {}),
}));

const { GET, maxDuration } = await import("./route");
const { runMembershipReminders } = await import("@/lib/services/memberships/reminders");
const { connection } = await import("next/server");

const SECRET = "x".repeat(48);
const ROUTE_URL = "http://localhost:3000/api/cron/membership-reminders";
const COUNTS: MembershipReminderCounts = { candidates: 4, sent: 2, failed: 1, skipped: 1, pendingUnknown: 0, remaining: 0 };

function call(authorization?: string): Promise<Response> {
  return GET(new Request(ROUTE_URL, { headers: authorization === undefined ? {} : { authorization } }));
}

let info: MockInstance<typeof console.info>;
let error: MockInstance<typeof console.error>;

beforeEach(() => {
  cron.secret = SECRET;
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.mocked(runMembershipReminders).mockReset();
  vi.mocked(connection).mockClear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("GET /api/cron/membership-reminders", () => {
  it.each([
    ["a missing header", undefined],
    ["a wrong secret", `Bearer ${"y".repeat(48)}`],
    ["another scheme", `Basic ${SECRET}`],
  ])("refuses %s with 401 before any other work", async (_case, authorization) => {
    const response = await call(authorization);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(connection).not.toHaveBeenCalled();
    expect(runMembershipReminders).not.toHaveBeenCalled();
  });

  it("refuses every request with the same 401 while CRON_SECRET is unset", async () => {
    cron.secret = undefined;
    for (const authorization of [undefined, "Bearer ", "Bearer undefined", `Bearer ${SECRET}`]) {
      const response = await call(authorization);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    }
    expect(connection).not.toHaveBeenCalled();
    expect(runMembershipReminders).not.toHaveBeenCalled();
  });

  it("runs the reminders with the request time and returns the counts", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-10T05:12:00Z"));
    vi.mocked(runMembershipReminders).mockResolvedValue(COUNTS);

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(COUNTS);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(runMembershipReminders).toHaveBeenCalledExactlyOnceWith({
      now: new Date("2027-01-10T05:12:00Z"),
      limit: 100,
      deadlineMs: 240_000,
    });
    expect(vi.mocked(connection).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(runMembershipReminders).mock.invocationCallOrder[0],
    );
    expect(info).toHaveBeenCalledExactlyOnceWith("[cron] membership-reminders", COUNTS);
    expect(error).not.toHaveBeenCalled();
  });

  it("answers 500 when the run fails and logs one line without the error message", async () => {
    const failure = Object.assign(new Error("Can't reach database server for member@example.test"), { code: "P1001" });
    vi.mocked(runMembershipReminders).mockRejectedValue(failure);

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(error).toHaveBeenCalledExactlyOnceWith("[cron] membership-reminders failed", { name: "Error", code: "P1001" });
    expect(JSON.stringify(error.mock.calls)).not.toContain("@");
    expect(info).not.toHaveBeenCalled();
  });

  it("allows the Hobby maximum duration", () => {
    expect(maxDuration).toBe(300);
  });
});
