import { inspect } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../../tests/support/database";
import {
  createCouplesPlan,
  createDayPassPlan,
  createGymTrialPlan,
  createPlan,
  createThreeMonthPlan,
} from "../../../../tests/support/factories";
import { getPublicOffer, loadPublicOffer, readPublicOffer } from "./public-offer";

const cache = vi.hoisted(() => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
/** Every way to read a session: the guards, and the request headers and cookies under them. */
const sessionRead = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("the public offer must not read the session");
  }),
);

vi.mock("next/cache", () => cache);
vi.mock("next/headers", () => ({ headers: sessionRead, cookies: sessionRead }));
vi.mock("@/lib/auth/session", () => ({
  getSessionUser: sessionRead,
  getCurrentUser: sessionRead,
  requireUser: sessionRead,
  requireRole: sessionRead,
  requirePageUser: sessionRead,
  requireSession: sessionRead,
}));

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

async function planNames(): Promise<string[]> {
  return (await readPublicOffer()).plans.map((plan) => plan.name);
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => expect.unreachable("expected a rejection"),
    (error: unknown) => error,
  );
}

/** The error Prisma really gives for a database nobody listens on; its message names the host. */
async function unreachableDatabaseError(): Promise<unknown> {
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: "postgresql://nobody:nothing@127.0.0.1:1/none" }),
  });
  try {
    return await rejection(client.plan.findMany());
  } finally {
    await client.$disconnect();
  }
}

function failPlanRead(error: unknown): void {
  vi.spyOn(db.plan, "findMany").mockRejectedValueOnce(error);
}

describe("readPublicOffer", () => {
  it("returns exactly the public fields, at every level", async () => {
    await db.gymSettings.create({ data: { id: 1, name: "Test Gym", timeZone: "Europe/Paris", capacity: 100 } });
    await db.openingHours.createMany({
      data: [
        { weekday: 7, opensAtMin: 480, closesAtMin: 1200 },
        { weekday: 1, opensAtMin: 360, closesAtMin: 1380 },
      ],
    });
    await createThreeMonthPlan({
      name: "Basic 3 months",
      description: "Internal note",
      stripeProductId: "prod_secret",
      stripePriceId: "price_secret",
    });
    await createDayPassPlan({ priceCents: 1000 });

    expect(await readPublicOffer()).toStrictEqual({
      timeZone: "Europe/Paris",
      openingHours: [
        { weekday: 1, opensAtMin: 360, closesAtMin: 1380 },
        { weekday: 7, opensAtMin: 480, closesAtMin: 1200 },
      ],
      plans: [
        {
          name: "Basic 3 months",
          classAccess: "NONE",
          intervalMonths: 3,
          priceCents: 8100,
          maxMembers: 1,
          maxFreezeDaysPerYear: 30,
        },
      ],
      dayPassCents: 1000,
    });
  });

  it("works on an empty database: no plans, no Day Pass, no hours, the default time zone", async () => {
    expect(await readPublicOffer()).toStrictEqual({
      timeZone: "Asia/Beirut",
      openingHours: [],
      plans: [],
      dayPassCents: null,
    });
  });

  it("never reads the session", async () => {
    await createPlan({ name: "Basic" });
    expect(await planNames()).toEqual(["Basic"]);
    expect(sessionRead).not.toHaveBeenCalled();
  });

  describe("plans", () => {
    it("lists plans for one and two people, with and without classes", async () => {
      await createPlan({ name: "Basic", sortOrder: 1 });
      await createPlan({ name: "Premium", sortOrder: 2, classAccess: "UNLIMITED" });
      await createCouplesPlan({ name: "Couples Basic", sortOrder: 3, classAccess: "NONE" });
      await createCouplesPlan({ name: "Couples Premium", sortOrder: 4 });

      expect((await readPublicOffer()).plans.map((p) => [p.name, p.maxMembers, p.classAccess])).toEqual([
        ["Basic", 1, "NONE"],
        ["Premium", 1, "UNLIMITED"],
        ["Couples Basic", 2, "NONE"],
        ["Couples Premium", 2, "UNLIMITED"],
      ]);
    });

    // A trial is always one-time and a plan for more than 2 people can't be stored (CHECK constraints),
    // so neither can fail on its own filter alone.
    it.each<[string, () => Promise<unknown>]>([
      ["inactive", () => createPlan({ active: false })],
      ["add-on", () => createPlan({ type: "ADDON" })],
      ["one-time", () => createDayPassPlan()],
      ["without open access", () => createPlan({ openAccess: false, classAccess: "UNLIMITED" })],
      ["trial", () => createGymTrialPlan()],
      ["not in USD", () => createPlan({ currency: "eur" })],
      ["with class credits", () => createPlan({ classAccess: "CREDITS", credits: 8 })],
    ])("leaves out a plan that is %s", async (_label, create) => {
      await create();
      await createPlan({ name: "Listed" });
      expect(await planNames()).toEqual(["Listed"]);
    });

    it("orders by sortOrder, then name", async () => {
      await createPlan({ name: "Alpha", sortOrder: 20 });
      await createPlan({ name: "Zulu", sortOrder: 10 });
      await createPlan({ name: "Mike", sortOrder: 10 });
      expect(await planNames()).toEqual(["Mike", "Zulu", "Alpha"]);
    });

    it.each([
      ["class access", { classAccess: "CREDITS", intervalMonths: 1 }],
      ["length", { classAccess: "NONE", intervalMonths: null }],
    ])("fails on a row with an unexpected %s instead of showing it", async (_label, wrong) => {
      const row = { name: "Wrong", priceCents: 3000, maxMembers: 1, maxFreezeDaysPerYear: 0, ...wrong };
      vi.spyOn(db.plan, "findMany").mockResolvedValueOnce([row] as never);
      await expect(readPublicOffer()).rejects.toMatchObject({ name: "UnexpectedPlanError" });
    });
  });

  describe("Day Pass", () => {
    it("is found by its rules, whatever its name", async () => {
      await createDayPassPlan({ name: "One visit", priceCents: 1250 });
      expect((await readPublicOffer()).dayPassCents).toBe(1250);
    });

    it.each<[string, () => Promise<unknown>]>([
      ["inactive", () => createDayPassPlan({ active: false })],
      ["add-on", () => createDayPassPlan({ type: "ADDON" })],
      ["recurring", () => createPlan()],
      ["without open access", () => createDayPassPlan({ openAccess: false, classAccess: "UNLIMITED" })],
      ["rolling", () => createDayPassPlan({ durationMode: "ROLLING" })],
      ["longer than a day", () => createDayPassPlan({ durationMode: "ROLLING", durationDays: 7 })],
      ["trial", () => createGymTrialPlan()],
      ["not in USD", () => createDayPassPlan({ currency: "eur" })],
      ["for two people", () => createDayPassPlan({ maxMembers: 2 })],
    ])("is null when the only candidate is %s", async (_label, create) => {
      await create();
      expect((await readPublicOffer()).dayPassCents).toBeNull();
    });

    it("takes the first by sortOrder, then name", async () => {
      await createDayPassPlan({ name: "Alpha", sortOrder: 20, priceCents: 300 });
      await createDayPassPlan({ name: "Zulu", sortOrder: 10, priceCents: 200 });
      await createDayPassPlan({ name: "Mike", sortOrder: 10, priceCents: 100 });
      expect((await readPublicOffer()).dayPassCents).toBe(100);
    });
  });
});

describe("getPublicOffer", () => {
  it("returns the offer and sets the cache lifetime and tag once", async () => {
    await createPlan({ name: "Basic" });
    expect(await getPublicOffer()).toStrictEqual(await readPublicOffer());
    expect(cache.cacheLife.mock.calls).toEqual([["hours"]]);
    expect(cache.cacheTag.mock.calls).toEqual([["public-offer"]]);
  });

  it("replaces a failed read's error with one that holds only its name and Prisma code", async () => {
    const original = await unreachableDatabaseError();
    expect(inspect(original)).toContain("127.0.0.1");
    failPlanRead(original);

    const error = await rejection(getPublicOffer());
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: "Error",
      message: "[landing] offer not loaded: PrismaClientKnownRequestError P1001",
    });
    expect(error).not.toHaveProperty("cause");
    expect(inspect(error, { showHidden: true })).not.toMatch(/127\.0\.0\.1|Can't reach/);
  });

  it.each<[string, unknown, string]>([
    [
      "an initialization error, which keeps its code in errorCode",
      new Prisma.PrismaClientInitializationError("no route to db.internal", "7.10.1", "P1001"),
      "PrismaClientInitializationError P1001",
    ],
    ["an error without a code, such as a connection timeout", new Error("timeout at db.internal"), "Error"],
    [
      "a code that isn't Prisma's",
      Object.assign(new Error("connect db.internal"), { code: "db.internal" }),
      "Error",
    ],
    ["something that isn't an Error", "db.internal is down", "string"],
  ])("names %s", async (_label, original, expected) => {
    failPlanRead(original);
    const error = await rejection(getPublicOffer());
    expect(error).toMatchObject({ message: `[landing] offer not loaded: ${expected}` });
    expect(inspect(error, { showHidden: true })).not.toContain("db.internal");
  });
});

describe("loadPublicOffer", () => {
  it("returns the offer", async () => {
    await createPlan({ name: "Basic" });
    expect(await loadPublicOffer()).toStrictEqual(await readPublicOffer());
  });

  it("returns null after a failed read and logs nothing", async () => {
    const logs = (["debug", "error", "info", "log", "warn"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    failPlanRead(new Error("connection lost"));

    expect(await loadPublicOffer()).toBeNull();
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });
});
