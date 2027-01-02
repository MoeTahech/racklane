import { describe, expect, it } from "vitest";
import { byTag, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { ProfileHeader } from "./profile-header";

describe("ProfileHeader", () => {
  it("has the name as the page's heading, with the email below it", () => {
    const root = renderMarkup(<ProfileHeader name="Dana Haddad" email="dana@example.test" />);
    expect(findAll(root, byTag("h1")).map(textOf)).toEqual(["Dana Haddad"]);
    expect(findAll(root, byTag("p")).map(textOf)).toEqual(["dana@example.test"]);
  });

  it("says what staff are at the gym", () => {
    const root = renderMarkup(<ProfileHeader name="Dana Haddad" email="dana@example.test" role="Trainer" />);
    expect(findAll(root, byTag("p")).map(textOf)).toEqual(["dana@example.test", "Trainer"]);
  });
});
