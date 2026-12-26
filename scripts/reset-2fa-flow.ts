/** The questions and answers of `npm run auth:reset-2fa`, apart from the terminal so they can be tested. */
import { db } from "../src/lib/db";
import { resetTwoFactor, TwoFactorError } from "../src/lib/services/two-factor";

export type Terminal = {
  ask: (question: string) => Promise<string>;
  print: (line: string) => void;
};

export const NEXT_STEPS = [
  "If someone else may know the password, reset it first.",
  "Then sign in and set up two-factor sign-in right away.",
] as const;

/** The host and name of the database, never the user or the password. `?host=` wins, as in `pg`. */
export function databaseTarget(connectionString: string, name: string): string {
  const url = new URL(connectionString);
  const host = url.searchParams.get("host") ?? url.hostname;
  return `${name} on ${url.port ? `${host}:${url.port}` : host}`;
}

const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** Names are user input: no control characters reach the terminal. */
const printable = (value: string) => value.replace(/\p{Cc}/gu, "");

/** Returns whether two-factor was reset; every other outcome changes nothing and says so. */
export async function runResetTwoFactor(terminal: Terminal, connectionString: string): Promise<boolean> {
  const { ask, print } = terminal;
  const refuse = (reason: string) => {
    print(`${reason} Nothing was changed.`);
    return false;
  };

  const [{ name: databaseName }] = await db.$queryRaw<{ name: string }[]>`SELECT current_database()::text AS name`;
  print(`Database: ${databaseTarget(connectionString, databaseName)}`);

  const email = normalizeEmail(await ask("Email: "));
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, role: true, twoFactorEnabled: true },
  });
  if (!user) return refuse("No user has that email.");
  if (!user.twoFactorEnabled) return refuse("Two-factor sign-in is not on for that user.");

  print(`Name: ${printable(user.name)}`);
  print(`Role: ${user.role}`);
  print("This removes their two-factor sign-in, signs them out everywhere and cancels an open password-reset link.");
  if (normalizeEmail(await ask("Type the email again to reset: ")) !== email) return refuse("The emails don't match.");

  try {
    await resetTwoFactor({ userId: user.id, now: new Date() });
  } catch (error) {
    if (error instanceof TwoFactorError) return refuse("Two-factor sign-in is not on for that user.");
    throw error;
  }
  print("Two-factor sign-in was reset.");
  for (const line of NEXT_STEPS) print(line);
  return true;
}
