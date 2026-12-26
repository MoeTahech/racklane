import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OutgoingEmail } from "@/lib/email/send";
import { createUser } from "../../../tests/support/factories";
import { Browser } from "../../../tests/support/two-factor";
import { db } from "@/lib/db";

/** Stands in for the SMTP server; `after()` tasks are collected as Next.js would keep them past the response. */
const mail = vi.hoisted(() => ({
  send: vi.fn<(email: OutgoingEmail) => Promise<void>>(),
  tasks: [] as Promise<unknown>[],
}));

vi.mock("@/lib/email/transports", () => ({
  smtpTransport: () => ({ send: mail.send }),
  consoleTransport: () => ({ send: mail.send }),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: Promise<unknown>) => {
    mail.tasks.push(task);
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  mail.send.mockReset();
  mail.tasks.length = 0;
});

async function requestLink(email: string) {
  const response = await new Browser().post("/send-verification-email", { email, callbackURL: "/" });
  return { status: response.status, body: await response.json() };
}

async function unverifiedEmail(): Promise<string> {
  const { id, email } = await createUser();
  await db.user.update({ where: { id }, data: { emailVerified: false } });
  return email;
}

describe("/send-verification-email", () => {
  it("answers a failed send like an unknown email and logs one line without the address", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mail.send.mockRejectedValue(Object.assign(new Error("refused"), { code: "EENVELOPE", responseCode: 550, command: "DATA" }));
    const email = await unverifiedEmail();

    const failed = await requestLink(email);
    const unknown = await requestLink(`unknown-${randomUUID()}@example.test`);

    expect(failed).toEqual(unknown);
    expect(failed.status).toBe(200);
    await expect(Promise.all(mail.tasks)).resolves.toBeDefined();
    expect(mail.send).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledExactlyOnceWith("[email] delivery failed", {
      name: "Error",
      code: "EENVELOPE",
      responseCode: 550,
      command: "DATA",
    });
  });

  it("doesn't wait for a send that hangs, and hands it to after()", async () => {
    let deliver: () => void = () => {};
    mail.send.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          deliver = resolve;
        }),
    );
    const email = await unverifiedEmail();

    expect((await requestLink(email)).status).toBe(200);

    await vi.waitFor(() => expect(mail.send).toHaveBeenCalledOnce());
    expect(mail.send.mock.calls[0][0].to).toBe(email);
    expect(mail.tasks).toHaveLength(1);
    deliver();
    await expect(mail.tasks[0]).resolves.toBeUndefined();
  });
});
