import "server-only";
import { APP_NAME } from "@/lib/brand";
import { env } from "@/lib/env";
import { consoleTransport, smtpTransport } from "./transports";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type EmailSender = { name: string; address: string };

export type OutgoingEmail = EmailMessage & { from: EmailSender };

export interface EmailTransport {
  send(email: OutgoingEmail): Promise<void>;
}

export class EmailDeliveryError extends Error {
  constructor() {
    super("Email delivery failed");
    this.name = "EmailDeliveryError";
  }
}

function describeFailure(error: unknown): Record<string, unknown> {
  if (typeof error !== "object" || error === null) return { type: typeof error };
  const { name, code, responseCode, command } = error as Record<string, unknown>;
  return { name, code, responseCode, command };
}

export type SendOptions = {
  /** Which email this is (for example `freeze_approved`), added to the failure log line. Never an address or a name. */
  kind?: string;
};

export function createEmailSender(transport: EmailTransport, from: EmailSender) {
  return async function send(message: EmailMessage, options: SendOptions = {}): Promise<void> {
    try {
      await transport.send({ ...message, from });
    } catch (error) {
      console.error("[email] delivery failed", {
        ...(options.kind === undefined ? {} : { kind: options.kind }),
        ...describeFailure(error),
      });
      throw new EmailDeliveryError();
    }
  };
}

let defaultSender: ReturnType<typeof createEmailSender> | undefined;

function getDefaultSender() {
  if (!defaultSender) {
    const transport =
      env.EMAIL_TRANSPORT === "smtp"
        ? smtpTransport({
            host: env.SMTP_HOST,
            port: env.SMTP_PORT,
            auth:
              env.SMTP_USER !== undefined && env.SMTP_PASSWORD !== undefined
                ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
                : undefined,
          })
        : consoleTransport();
    defaultSender = createEmailSender(transport, { name: APP_NAME, address: env.EMAIL_FROM_ADDRESS });
  }
  return defaultSender;
}

export function sendEmail(message: EmailMessage, options?: SendOptions): Promise<void> {
  return getDefaultSender()(message, options);
}
