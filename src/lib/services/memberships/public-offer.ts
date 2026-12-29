import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { PublicPlan } from "@/lib/memberships-ui/plan-builder";
import { getGymClock } from "./internal";
import type { GymClock } from "./rules";

export const PUBLIC_OFFER_TAG = "public-offer";

export type PublicOffer = GymClock & {
  plans: PublicPlan[];
  /** Null while no Day Pass is on sale. */
  dayPassCents: number | null;
};

/** What both the listed plans and the Day Pass must be. */
const onSale = { active: true, type: "BASE", openAccess: true, trialKind: null, currency: "usd" } as const satisfies Prisma.PlanWhereInput;

const displayOrder = [{ sortOrder: "asc" }, { name: "asc" }] as const satisfies Prisma.PlanOrderByWithRelationInput[];

const publicPlanSelect = {
  name: true,
  classAccess: true,
  intervalMonths: true,
  priceCents: true,
  maxMembers: true,
  maxFreezeDaysPerYear: true,
} as const satisfies Prisma.PlanSelect;

/** Its own name, because a failed read is logged by name and code only. */
class UnexpectedPlanError extends Error {
  override name = "UnexpectedPlanError";
}

/** The query already leaves such rows out, so one that gets here is a bug and fails the read. */
function toPublicPlan({
  classAccess,
  intervalMonths,
  ...plan
}: Prisma.PlanGetPayload<{ select: typeof publicPlanSelect }>): PublicPlan {
  if ((classAccess !== "NONE" && classAccess !== "UNLIMITED") || intervalMonths === null) {
    throw new UnexpectedPlanError("A plan outside the public offer was selected");
  }
  return { ...plan, classAccess, intervalMonths };
}

/**
 * The plans, Day Pass price and opening hours anyone may see. Unlike the read models in
 * `queries.ts` it calls no `requireUser`: the landing page is for signed-out visitors, and the
 * result is cached for everyone. So it must never read a user, a session or a request value, takes
 * no arguments (each value would be its own cache entry), and selects no id, slug, description or
 * Stripe field. Pages call `loadPublicOffer`, not this uncached read.
 */
export async function readPublicOffer(): Promise<PublicOffer> {
  const [{ timeZone, openingHours }, plans, dayPass] = await Promise.all([
    getGymClock(db),
    db.plan.findMany({
      where: {
        ...onSale,
        billing: "RECURRING",
        classAccess: { in: ["NONE", "UNLIMITED"] },
        maxMembers: { in: [1, 2] },
      },
      orderBy: [...displayOrder],
      select: publicPlanSelect,
    }),
    db.plan.findFirst({
      where: { ...onSale, billing: "ONE_TIME", durationMode: "CALENDAR_DAYS", durationDays: 1, maxMembers: 1 },
      orderBy: [...displayOrder],
      select: { priceCents: true },
    }),
  ]);
  return { timeZone, openingHours, plans: plans.map(toPublicPlan), dayPassCents: dayPass?.priceCents ?? null };
}

/** `error.name` (class names are shortened in the production build), then Prisma's code if it has one. */
function describeReadError(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const { code, errorCode } = error as { code?: unknown; errorCode?: unknown };
  const prismaCode = [code, errorCode].find((value) => typeof value === "string" && /^P\d{4}$/.test(value));
  return prismaCode ? `${error.name} ${prismaCode}` : error.name;
}

/**
 * `readPublicOffer`, cached for all visitors and instances: refreshed after an hour, dropped after a
 * day without visits. A failed read is never cached. Next logs an error thrown in here in full, and
 * Prisma's message can name the database host, so the error is replaced, without a `cause`.
 */
export async function getPublicOffer(): Promise<PublicOffer> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(PUBLIC_OFFER_TAG);
  try {
    return await readPublicOffer();
  } catch (error) {
    throw new Error(`[landing] offer not loaded: ${describeReadError(error)}`);
  }
}

/**
 * The offer, or null when it can't be read; Next has already logged why. Call it only after
 * `await connection()`, so a build or a prefetch never queries the database.
 */
export async function loadPublicOffer(): Promise<PublicOffer | null> {
  try {
    return await getPublicOffer();
  } catch {
    return null;
  }
}
