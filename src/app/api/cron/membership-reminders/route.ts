import { connection } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { env } from "@/lib/env";
import { runMembershipReminders } from "@/lib/services/memberships/reminders";

/** The Vercel Hobby maximum; the run stops claiming at `DEADLINE_MS`, leaving a margin. */
export const maxDuration = 300;

const BATCH_LIMIT = 100;
/** Leaves 225 s for the last claim: a worst-case send under `SMTP_TIMEOUTS` (210 s) plus about 15 s of database work. */
const DEADLINE_MS = 75_000;

const NO_STORE = { "Cache-Control": "no-store" };

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
}

export async function GET(request: Request): Promise<Response> {
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }

  await connection();
  try {
    const counts = await runMembershipReminders({ now: new Date(), limit: BATCH_LIMIT, deadlineMs: DEADLINE_MS });
    console.info("[cron] membership-reminders", counts);
    return Response.json(counts, { headers: NO_STORE });
  } catch (error) {
    console.error("[cron] membership-reminders failed", {
      name: error instanceof Error ? error.name : typeof error,
      code: errorCode(error),
    });
    return Response.json({ error: "failed" }, { status: 500, headers: NO_STORE });
  }
}
