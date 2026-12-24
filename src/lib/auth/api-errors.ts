import "server-only";
import { APIError } from "better-auth/api";

export function tooManyRequests(retryAfterSeconds: number): APIError {
  const retryAfter = String(retryAfterSeconds);
  return new APIError(
    "TOO_MANY_REQUESTS",
    { message: "Too many requests. Please try again later." },
    { "Retry-After": retryAfter, "X-Retry-After": retryAfter },
  );
}
