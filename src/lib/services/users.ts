import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { ROLES, type AppRole } from "@/lib/auth/constants";
import { requireRole, requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { DEFAULT_TIME_ZONE } from "@/lib/services/memberships/internal";

export const USERS_PAGE_SIZE = 25;

export const userListQuery = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

/** A `q` search param as the lists read it: trimmed, and empty for one they ignore. */
export function parseListSearch(value: unknown): string {
  return userListQuery.shape.q.parse(value) ?? "";
}

const usersQuery = userListQuery.extend({ role: z.enum(ROLES).optional().catch(undefined) });

export type UserListItem = { id: string; name: string; email: string; role: AppRole; createdAt: Date };

/** How many people a filter shows, for the search it keeps; `all` is everyone. */
export type UserListCounts = Record<AppRole | "all", number>;

/** Everyone who isn't anonymized, narrowed to a name or email that contains `query`. */
export function userSearchWhere(query: string): Prisma.UserWhereInput {
  return {
    anonymizedAt: null,
    ...(query
      ? { OR: [{ name: { contains: query, mode: "insensitive" } }, { email: { contains: query.toLowerCase() } }] }
      : {}),
  };
}

/** Whether the signed-in person has confirmed their email address. */
export async function isMyEmailConfirmed(): Promise<boolean> {
  const { id } = await requireUser();
  const { emailVerified } = await db.user.findUniqueOrThrow({ where: { id }, select: { emailVerified: true } });
  return emailVerified;
}

/** The people who can sign in, newest first, by name or email and by role (unknown roles are ignored). */
export async function listUsers(params: unknown): Promise<{
  users: UserListItem[];
  counts: UserListCounts;
  page: number;
  pageCount: number;
  query: string;
  role: AppRole | null;
  timeZone: string;
}> {
  await requireRole("ADMIN");
  const { q, page, role } = usersQuery.parse(params ?? {});
  const query = q ?? "";
  const searched = userSearchWhere(query);

  const [users, perRole, settings] = await Promise.all([
    db.user.findMany({
      where: { ...searched, ...(role ? { role } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    }),
    db.user.groupBy({ by: ["role"], where: searched, _count: { _all: true } }),
    db.gymSettings.findUnique({ where: { id: 1 }, select: { timeZone: true } }),
  ]);

  const counts: UserListCounts = { all: 0, MEMBER: 0, TRAINER: 0, ADMIN: 0 };
  for (const row of perRole) {
    counts[row.role] = row._count._all;
    counts.all += row._count._all;
  }

  return {
    users,
    counts,
    page,
    pageCount: Math.max(1, Math.ceil(counts[role ?? "all"] / USERS_PAGE_SIZE)),
    query,
    role: role ?? null,
    timeZone: settings?.timeZone ?? DEFAULT_TIME_ZONE,
  };
}

export type TrainerListItem = { id: string; name: string; email: string; createdAt: Date };

const nameCollator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/**
 * Every active user with the TRAINER role, or those `q` finds by name or email. Sorted by name here, so the order
 * doesn't depend on the database collation.
 */
export async function listTrainers({ q }: { q?: unknown } = {}): Promise<TrainerListItem[]> {
  await requireRole("ADMIN");
  const trainers = await db.user.findMany({
    where: { ...userSearchWhere(parseListSearch(q)), role: "TRAINER" },
    select: { id: true, name: true, email: true, createdAt: true },
  });
  return trainers.sort((a, b) => nameCollator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
