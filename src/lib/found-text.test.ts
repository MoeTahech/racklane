import { expect, it } from "vitest";
import { foundText } from "./found-text";

it.each([
  [0, "No people found"],
  [1, "1 person found"],
  [3, "3 people found"],
])("says how many of %i were found", (count, text) => {
  expect(foundText(count, "person", "people")).toBe(text);
});
