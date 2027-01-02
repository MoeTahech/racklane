import { ArrowRightIcon } from "lucide-react";
import { StatValue } from "./stat-value";

type DayAndMonth = { day: string; month: string };

function DateTile({ day, month }: DayAndMonth) {
  return (
    <span className="flex h-11.5 w-11 flex-col items-center justify-center rounded-[0.625rem] border border-transparent bg-card text-xs leading-tight font-semibold">
      <StatValue size="tile">{day}</StatValue>
      {month}
    </span>
  );
}

/** A first and a last day as two small calendar pages. For the eye only: the text beside them says the days too. */
export function DateTiles({ first, last }: { first: DayAndMonth; last: DayAndMonth }) {
  return (
    <span aria-hidden data-slot="date-tiles" className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
      <DateTile {...first} />
      <ArrowRightIcon className="size-4.5" />
      <DateTile {...last} />
    </span>
  );
}
