-- CreateEnum
CREATE TYPE "reminder_status" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "membership_reminders" (
    "id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "period_end" TIMESTAMPTZ(3) NOT NULL,
    "status" "reminder_status" NOT NULL,
    "attempts" INTEGER NOT NULL,
    "claimed_at" TIMESTAMPTZ(3) NOT NULL,
    "sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membership_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "membership_reminders_status_period_end_idx" ON "membership_reminders"("status", "period_end");

-- CreateIndex
CREATE INDEX "membership_reminders_user_id_idx" ON "membership_reminders"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_reminders_membership_id_user_id_period_end_key" ON "membership_reminders"("membership_id", "user_id", "period_end");

-- AddForeignKey
ALTER TABLE "membership_reminders" ADD CONSTRAINT "membership_reminders_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_reminders" ADD CONSTRAINT "membership_reminders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Constraints not expressible in Prisma schema ───────────────────────────
-- Keep in sync with prisma/schema.prisma. Prisma does not diff CHECK
-- constraints, partial indexes, or triggers; changes go in a new migration.

-- Membership reminders: at most 3 send attempts per reminder, and a sent
-- time exactly when the reminder was sent.
ALTER TABLE "membership_reminders"
  ADD CONSTRAINT "membership_reminders_attempts_check" CHECK ("attempts" BETWEEN 1 AND 3),
  ADD CONSTRAINT "membership_reminders_sent_at_check" CHECK (("status" = 'SENT') = ("sent_at" IS NOT NULL));
