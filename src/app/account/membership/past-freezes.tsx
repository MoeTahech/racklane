import { DateTiles } from "@/components/date-tiles";
import { Fold } from "@/components/fold";
import { FreezeStatusBadge } from "@/components/status-badge";
import { formatDay, freezeDayCount, freezeTiles, pastFreezesText, pluralDays } from "@/lib/memberships-ui/display";
import { FREEZE_CATEGORY_LABELS } from "@/lib/memberships-ui/labels";
import type { MyFreeze } from "@/lib/services/memberships/queries";
import { freezeDisplayStatus } from "@/lib/services/memberships/rules";

type Moment = { timeZone: string; now: Date };

/** The front desk's answer to a refused request, else when it was made; a partner sees neither. */
function requestText({ status, reason, requestedAt }: MyFreeze, timeZone: string): string | null {
  if (status === "REJECTED" && reason) return `Front desk: ${reason}`;
  return requestedAt ? `Requested on ${formatDay(requestedAt, timeZone)}` : null;
}

function PastFreeze({ freeze, timeZone, now }: { freeze: MyFreeze } & Moment) {
  const { first, last, year } = freezeTiles(freeze, timeZone, now);
  const days = `${pluralDays(freezeDayCount(freeze, timeZone))}${year ? ` in ${year}` : ""}`;
  const request = requestText(freeze, timeZone);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-1 rounded-[0.875rem] bg-panel py-2.5 pr-3.5 pl-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <DateTiles first={first} last={last} />
      <div className="leading-snug wrap-anywhere">
        <p className="font-semibold">
          <span className="sr-only">
            {first.day} {first.month} to {last.day} {last.month},{" "}
          </span>
          {days}
          {freeze.category ? `, ${FREEZE_CATEGORY_LABELS[freeze.category].toLowerCase()}` : null}
        </p>
        {request ? <p className="text-sm text-muted-foreground">{request}</p> : null}
      </div>
      <div className="col-start-2 sm:col-start-3">
        <FreezeStatusBadge status={freezeDisplayStatus(freeze, now)} />
      </div>
    </li>
  );
}

/** Freezes that are over, and requests that came to nothing, folded. The running one and an open one are in the side panel. */
export function PastFreezes({ freezes, timeZone, now }: { freezes: readonly MyFreeze[] } & Moment) {
  if (freezes.length === 0) return null;
  return (
    <Fold title="Past freezes" note={pastFreezesText(freezes, now)}>
      <ul className="flex flex-col gap-2">
        {freezes.map((freeze) => (
          <PastFreeze key={freeze.id} freeze={freeze} timeZone={timeZone} now={now} />
        ))}
      </ul>
    </Fold>
  );
}
