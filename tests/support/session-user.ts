import type { User } from "@/generated/prisma/client";

export type SessionUserRow = Pick<User, "id" | "name" | "email" | "role" | "twoFactorEnabled">;

/** The signed-in user the guards see for `row`: a created user, or literal fields where no database is involved. */
export function sessionUser(row: SessionUserRow) {
  const { id, name, email, role, twoFactorEnabled } = row;
  return { id, name, email, role, twoFactorEnabled };
}
