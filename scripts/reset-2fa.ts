/**
 * Removes a user's two-factor sign-in, for someone locked out of their authenticator app.
 *
 *   npm run auth:reset-2fa
 *
 * Interactive only: it names the database, asks for the email, shows who that is and asks for the
 * email again. `docs/deploy.md` section 12 has the steps for a deployed database.
 */
import { createInterface } from "node:readline/promises";
import { db } from "../src/lib/db";
import { env } from "../src/lib/env";
import { runResetTwoFactor } from "./reset-2fa-flow";

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
}

async function main() {
  if (!process.stdin.isTTY) {
    console.error("auth:reset-2fa is interactive only: run it in a terminal. Nothing was changed.");
    process.exitCode = 1;
    return;
  }
  const reset = await runResetTwoFactor({ ask, print: (line) => console.info(line) }, env.DATABASE_URL);
  if (!reset) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
