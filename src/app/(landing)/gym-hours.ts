import { connection } from "next/server";
import { openingHoursLines, type OpeningHoursLine } from "@/lib/opening-hours";
import { loadPublicOffer } from "@/lib/services/memberships/public-offer";

/** Instead of the hours when there are none or they can't be read. */
export const NO_HOURS = "Ask at the front desk for our opening hours.";

/** For visitors without JavaScript, for whom the hours never arrive. */
export const NO_SCRIPT_HOURS = "Turn on JavaScript to see our opening hours, or ask at the front desk.";

/** The week's hours, for the opening and the footer. Waits for a visit; Next shares the read within one request. */
export async function loadHoursLines(): Promise<OpeningHoursLine[]> {
  await connection();
  return openingHoursLines((await loadPublicOffer())?.openingHours ?? []);
}
