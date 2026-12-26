import { vi } from "vitest";

/** The sources of the regular expressions whose `test` ran on exactly `text` during `run`, in order. */
export function patternsTestedOn(text: string, run: () => void): string[] {
  const spy = vi.spyOn(RegExp.prototype, "test");
  try {
    run();
    return spy.mock.calls.flatMap(([tested], call) => (tested === text ? [(spy.mock.contexts[call] as RegExp).source] : []));
  } finally {
    spy.mockRestore();
  }
}
