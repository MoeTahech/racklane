import { z } from "zod";
import { hasNoContactData } from "@/lib/services/memberships/schemas";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters. Don't reuse a password from another site.`;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

/**
 * What a link needs and a name doesn't: a slash, or a dot with two letters or digits right before it
 * (hyphens may stand between them, "win-a.xyz") and two letters right after it, in any alphabet
 * (accents may be separate marks). Initials pass ("J.R.Haddad", "J.-P.Haddad"); "Dr.Haddad" needs a
 * space. Stricter than `hasNoContactData`, which free text shares.
 */
const LINK_IN_NAME = /[/\\]|[\p{L}\p{N}]\p{M}*-*[\p{L}\p{N}]\p{M}*\.\p{L}\p{M}*\p{L}/u;

/**
 * Names go into our emails, also to addresses nobody has verified yet, so they hold no link, email
 * address or control character. Control characters are checked before trimming, which would hide a
 * line break at either end: the sign-up hook only validates, and Better Auth stores the name as sent.
 */
export const nameSchema = z
  .string()
  .regex(/^[^\p{Cc}]*$/u, "Enter your name on one line, without tabs or other control characters")
  .trim()
  .min(1, "Enter your name")
  // `abort`: Zod runs the later checks even after a failed one, and their patterns take minutes on a very long text.
  .max(NAME_MAX_LENGTH, { error: `Use at most ${NAME_MAX_LENGTH} characters`, abort: true })
  .refine(hasNoContactData, "Enter your name without links or email addresses")
  .refine((name) => !LINK_IN_NAME.test(name), "Enter your name without links. Put a space after a dot.");

export const signUpSchema = z.object({ name: nameSchema, email: emailSchema, password: passwordSchema });

/**
 * The body `/sign-up/email` accepts: what our form sends and nothing else. Better Auth would store an
 * `image`, and it stores the name as sent, so spaces around it are refused instead of trimmed.
 */
export const signUpRequestSchema = z.strictObject({
  ...signUpSchema.shape,
  name: z
    .string()
    .refine((name) => name === name.trim(), "Enter your name without spaces around it")
    .pipe(nameSchema),
  callbackURL: z.string().optional(),
});

/** A password the user already has: only its presence is checked. */
export const currentPasswordSchema = z.object({ password: z.string().min(1, "Enter your password") });

export const signInSchema = currentPasswordSchema.extend({ email: emailSchema });

export const emailOnlySchema = z.object({ email: emailSchema });

/** Codes are often shown or pasted in groups ("123 456"). */
const codeWithoutSpaces = z.string().transform((value) => value.replace(/\s+/g, ""));

/** The code an authenticator app shows. */
export const appCodeSchema = z.object({
  code: codeWithoutSpaces.pipe(
    z.string().min(1, "Enter the code from your app").regex(/^\d{6}$/, "Enter the 6 digits your app shows"),
  ),
});

/** A recovery code as Better Auth makes them. Upper and lower case differ, so the case is kept. */
export const recoveryCodeSchema = z.object({
  code: codeWithoutSpaces.pipe(
    z
      .string()
      .min(1, "Enter a recovery code")
      .regex(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/, "Enter the whole code with its dash, like aB3dE-fG7hJ"),
  ),
});

/** How a user proves the second factor. */
export type CodeMethod = "app" | "recovery";

/** The password and a code, which every change to two-factor sign-in asks for. */
export const twoFactorProofSchemas = {
  app: currentPasswordSchema.extend(appCodeSchema.shape),
  recovery: currentPasswordSchema.extend(recoveryCodeSchema.shape),
} satisfies Record<CodeMethod, z.ZodType>;

export const newPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
  });

/** First error message per field, for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    result[key] ??= issue.message;
  }
  return result;
}
