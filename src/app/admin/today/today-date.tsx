import { ADMIN_HOME } from "@/components/layout/nav";
import { requirePageUser } from "@/lib/auth/session";
import { loadOrNull } from "@/lib/load-or-null";
import { getGymMoment } from "@/lib/services/memberships/queries";
import { formatLocalDateInWords, localDateOf } from "@/lib/time";

/** The day it is at the gym: "Wednesday 30 December". */
export async function TodayDate() {
  await requirePageUser(ADMIN_HOME, "ADMIN");
  const moment = await loadOrNull("[today] date unavailable", getGymMoment);
  return moment ? formatLocalDateInWords(localDateOf(moment.now, moment.timeZone)) : null;
}
