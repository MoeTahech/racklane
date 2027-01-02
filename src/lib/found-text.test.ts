import { expect, it } from "vitest";
import { countText, foundText } from "./found-text";

it.each([
  [0, "0 people"],
  [1, "1 person"],
  [5, "5 people"],
])("says what a count of %i counts", (count, text) => {
  expect(countText(count, "person", "people")).toBe(text);
});

it.each([
  [0, "No people found"],
  [1, "1 person found"],
  [3, "3 people found"],
])("says how many of %i were found", (count, text) => {
  expect(foundText(count, "person", "people")).toBe(text);
});
