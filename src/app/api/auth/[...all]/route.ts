import { isAuthHttpEndpoint } from "@/lib/auth/http-endpoints";
import { auth } from "@/lib/auth/server";

/** Far above any body our forms send. */
const MAX_BODY_BYTES = 16 * 1024;

/**
 * The request with its body read into memory, or null when the body is too large. Counts the bytes
 * that arrive and stops reading at the limit; `Content-Length` is only what the client claims.
 */
async function withLimitedBody(request: Request): Promise<Request | null> {
  if (!request.body) return request;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      // Not awaited: the client decides when, or if, the rest of the body ends.
      reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new Request(request.url, { method: request.method, headers: request.headers, body: Buffer.concat(chunks) });
}

/** Better Auth's limiter sets only `X-Retry-After`; add the standard header. */
function withRetryAfter(response: Response): Response {
  const retryAfter = response.headers.get("X-Retry-After");
  if (response.status !== 429 || !retryAfter || response.headers.has("Retry-After")) return response;

  const patched = new Response(response.body, response);
  patched.headers.set("Retry-After", retryAfter);
  return patched;
}

async function handle(request: Request): Promise<Response> {
  if (!isAuthHttpEndpoint(request)) return new Response(null, { status: 404 });
  const limited = await withLimitedBody(request);
  if (!limited) return new Response(null, { status: 413 });
  return withRetryAfter(await auth.handler(limited));
}

// Every method, so that Next.js doesn't answer the others itself (405, or 204 for OPTIONS).
export {
  handle as DELETE,
  handle as GET,
  handle as HEAD,
  handle as OPTIONS,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
