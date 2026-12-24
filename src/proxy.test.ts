import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

const RECEIPT = "/receipts/0197a3c2-1111-7000-8000-000000000001";

describe("proxy", () => {
  it.each(["/admin", "/trainer/classes", "/account/membership", RECEIPT])("runs on %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/", "/sign-in", "/invite/membership/token"])("leaves %s alone", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it("sends a signed-out visitor to sign in with the receipt as the return path", () => {
    const response = proxy(new NextRequest(`http://localhost${RECEIPT}`));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("next")).toBe(RECEIPT);
  });
});
