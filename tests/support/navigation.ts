import type * as Navigation from "next/navigation";

type Router = ReturnType<typeof Navigation.useRouter>;

const noop = () => {};

/** What `useRouter()` returns in tests: components render outside the App Router, where it throws. */
export const testRouter: Router = {
  back: noop,
  forward: noop,
  refresh: noop,
  push: noop,
  replace: noop,
  prefetch: noop,
  bfcacheId: "_b_0_",
};

/**
 * `next/navigation` with `testRouter` for `useRouter`, for components that read the route's
 * `bfcacheId` (`useStaleAfterNavigation`):
 * `vi.mock("next/navigation", async (importOriginal) => (await import("<path>/tests/support/navigation")).withTestRouter(importOriginal))`.
 */
export async function withTestRouter(importOriginal: () => Promise<typeof Navigation>): Promise<typeof Navigation> {
  return { ...(await importOriginal()), useRouter: () => testRouter };
}
