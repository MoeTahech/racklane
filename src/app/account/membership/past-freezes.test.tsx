import { describe, expect, it } from "vitest";
import type { MyFreeze } from "@/lib/services/memberships/queries";
import { startOfZonedDay } from "@/lib/time";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { PastFreezes } from "./past-freezes";

const TZ = "Asia/Beirut";
const NOW = new Date("2027-01-01T10:00:00.000Z");

const COMPLETED: MyFreeze = {
  id: "freeze-1",
  status: "COMPLETED",
  startsAt: startOfZonedDay({ year: 2026, month: 12, day: 10 }, TZ),
  endsAt: startOfZonedDay({ year: 2026, month: 12, day: 17 }, TZ),
  category: "INJURY_OR_ILLNESS",
  reason: null,
  requestedAt: startOfZonedDay({ year: 2026, month: 12, day: 2 }, TZ),
};

const render = (freezes: MyFreeze[]) => renderMarkup(<PastFreezes freezes={freezes} timeZone={TZ} now={NOW} />);
const items = (freezes: MyFreeze[]) => findAll(render(freezes), byTag("li"));
/** The row without the calendar pages, which are for the eye only. */
const textOfRow = (item: ReturnType<typeof items>[number]) =>
  textOf(item).slice(textOf(find(item, byAttr("data-slot", "date-tiles"))!).length);

describe("PastFreezes", () => {
  it("is not there without past freezes", () => {
    expect(textOf(render([]))).toBe("");
  });

  it("says how many there were while it is closed", () => {
    const summary = find(render([COMPLETED, { ...COMPLETED, id: "freeze-2", status: "CANCELLED" }]), byTag("summary"))!;
    expect(textOf(summary)).toBe("Past freezes2 requests, 1 used");
  });

  it("shows a freeze's days, its reason, when it was requested and its status", () => {
    const [item] = items([COMPLETED]);
    expect(textOf(find(item, byAttr("data-slot", "date-tiles"))!)).toBe("10Dec16Dec");
    expect(find(item, byAttr("data-slot", "date-tiles"))?.attrs["aria-hidden"]).toBe("true");
    expect(textOfRow(item)).toBe("10 Dec to 16 Dec, 7 days, injury or illnessRequested on 2 Dec 2026Completed");
  });

  it("shows the front desk's answer to a refused request in place of its date", () => {
    const [item] = items([{ ...COMPLETED, status: "REJECTED", reason: "Closed for repairs" }]);
    expect(textOf(item)).toContain("Front desk: Closed for repairs");
    expect(textOf(item)).not.toContain("Requested on");
  });

  it("shows a partner the days only, without the owner's reason or the request", () => {
    const [item] = items([{ ...COMPLETED, category: null, requestedAt: null }]);
    expect(textOfRow(item)).toBe("10 Dec to 16 Dec, 7 daysCompleted");
  });
});
