import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type VercelConfig = { crons?: { path: string; schedule: string }[] };

const root = fileURLToPath(new URL("..", import.meta.url));
const config = JSON.parse(readFileSync(`${root}/vercel.json`, "utf8")) as VercelConfig;
const crons = config.crons ?? [];

/** Hobby allows one run per day per job: a fixed minute and hour, every day. */
const DAILY = /^(\d{1,2}) (\d{1,2}) \* \* \*$/;

describe("vercel.json crons", () => {
  it("has the membership reminders job", () => {
    expect(crons.map((cron) => cron.path)).toContain("/api/cron/membership-reminders");
  });

  it.each(crons)("$path has a route handler", ({ path }) => {
    expect(path).toMatch(/^\/api\/cron\/[a-z0-9-]+$/);
    expect(existsSync(`${root}/src/app${path}/route.ts`)).toBe(true);
  });

  it.each(crons)("$path runs once a day ($schedule)", ({ schedule }) => {
    const match = DAILY.exec(schedule);
    expect(match).not.toBeNull();
    const [, minute, hour] = match!;
    expect(Number(minute)).toBeLessThan(60);
    expect(Number(hour)).toBeLessThan(24);
  });

  it("carries only the path and the schedule: no query string, no secret", () => {
    for (const cron of crons) {
      expect(Object.keys(cron).sort()).toEqual(["path", "schedule"]);
      expect(cron.path).not.toMatch(/[?#]/);
    }
  });
});
