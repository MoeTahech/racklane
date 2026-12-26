import { describe, expect, it } from "vitest";
import {
  afterSignInPath,
  authPageHref,
  GUEST_ONLY_PATHS,
  safeRedirectPath,
  verificationCallbackURL,
  verificationLink,
} from "./redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/account", "/account"],
    ["/admin/users?q=sam#top", "/admin/users?q=sam#top"],
    ["/invite/trainer/abc", "/invite/trainer/abc"],
    ["/a/../b", "/b"],
  ])("keeps relative path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["account"],
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["\\\\evil.example"],
    ["/\r\nSet-Cookie:x"],
    ["javascript:alert(1)"],
    [`/${"a".repeat(3000)}`],
    ["/.//evil.com"],
    ["/x/..//evil.com"],
    ["/%2e//evil.com"],
  ])("rejects %j", (input) => {
    expect(safeRedirectPath(input)).toBe("/");
    expect(safeRedirectPath(input, "/account")).toBe("/account");
  });

  it("uses the given fallback", () => {
    expect(safeRedirectPath("https://evil.example", "/account")).toBe("/account");
  });
});

describe("afterSignInPath", () => {
  it.each([
    ["/account", "/account"],
    ["/account/membership", "/account/membership"],
    ["/invite/membership/abc", "/invite/membership/abc"],
    ["/admin/users?q=sam#top", "/admin/users?q=sam#top"],
    ["/sign-in-help", "/sign-in-help"],
    ["/account?next=/sign-in", "/account?next=/sign-in"],
    ["/forgot-password", "/forgot-password"],
    ["/forgot-password?next=/admin", "/forgot-password?next=/admin"],
  ])("keeps the safe path %s", (input, expected) => {
    expect(afterSignInPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    [[]],
  ])("falls back to /account for %j", (input) => {
    expect(afterSignInPath(input)).toBe("/account");
  });

  it("uses the first value of a repeated parameter", () => {
    expect(afterSignInPath(["/invite/membership/abc", "/admin"])).toBe("/invite/membership/abc");
    expect(afterSignInPath(["https://evil.example", "/admin"])).toBe("/account");
  });

  it("treats only sign-in and sign-up as guest-only", () => {
    expect(GUEST_ONLY_PATHS).toEqual(["/sign-in", "/sign-up"]);
  });

  it.each(GUEST_ONLY_PATHS.flatMap((path) => [path, `${path}/`, `${path}?next=/admin`, `${path}/?next=/admin`, `${path}#top`]))(
    "sends the guest-only page %s to /account",
    (input) => {
      expect(afterSignInPath(input)).toBe("/account");
    },
  );

  it("does not follow a nested guest-only next", () => {
    expect(afterSignInPath("/sign-in?next=/sign-up?next=/admin")).toBe("/account");
  });
});

describe("verificationCallbackURL", () => {
  it("carries a normal next", () => {
    expect(verificationCallbackURL("/invite/membership/abc")).toBe(
      "/verify-email?verified=1&next=%2Finvite%2Fmembership%2Fabc",
    );
  });

  it("falls back to /account for an unsafe, guest-only or missing next", () => {
    for (const next of ["https://evil.example", "/sign-in", null]) {
      expect(verificationCallbackURL(next)).toBe("/verify-email?verified=1&next=%2Faccount");
    }
  });
});

describe("verificationLink", () => {
  const betterAuthUrl = (callbackURL: string) =>
    `https://gym.example/api/auth/verify-email?token=a.b-c_d&callbackURL=${encodeURIComponent(callbackURL)}`;

  it.each([
    [verificationCallbackURL("/invite/membership/abc?x=1&y=2"), "/invite/membership/abc?x=1&y=2"],
    ["/", "/account"],
    ["/account/membership", "/account"],
    ["https://evil.example/verify-email?next=/admin", "/account"],
    ["/verify-email?next=//evil.example", "/account"],
    ["http://[", "/account"],
  ])("comes back to /verify-email from the callback %s", (callbackURL, next) => {
    const link = new URL(verificationLink(betterAuthUrl(callbackURL)));
    expect(link.origin + link.pathname).toBe("https://gym.example/api/auth/verify-email");
    expect(link.searchParams.get("token")).toBe("a.b-c_d");
    expect(link.searchParams.get("callbackURL")).toBe(verificationCallbackURL(next));
  });
});

describe("authPageHref", () => {
  it("returns to `next` and carries nothing else", () => {
    const href = authPageHref("/sign-up", "/invite/membership/abc");
    expect(href).toBe("/sign-up?next=%2Finvite%2Fmembership%2Fabc");
    const url = new URL(href, "http://fitgate.invalid");
    expect(url.pathname).toBe("/sign-up");
    expect([...url.searchParams.keys()]).toEqual(["next"]);
  });

  it("encodes characters that would end the value", () => {
    const url = new URL(authPageHref("/sign-in", "/x?a=1&b=2#top"), "http://fitgate.invalid");
    expect([...url.searchParams.keys()]).toEqual(["next"]);
    expect(url.searchParams.get("next")).toBe("/x?a=1&b=2#top");
  });
});
