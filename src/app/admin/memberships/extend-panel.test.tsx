import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { ExtendButton, ExtendPanelBody } from "./extend-panel";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));
vi.mock("./actions", () => ({ extendMembershipAction: vi.fn() }));

const EXTENSION = {
  priceCents: 8100,
  currency: "usd",
  currentEnd: new Date("2026-12-02T08:00:00.000Z"),
  newEnd: new Date("2027-01-02T08:00:00.000Z"),
};
const PAYER = { name: "Sami Khan", getsEmail: true };

function body({ newEnd = EXTENSION.newEnd, payer = PAYER } = {}) {
  return renderMarkup(
    <div>
      <ExtendPanelBody membershipId="membership-1" payer={payer} extension={{ ...EXTENSION, newEnd }} timeZone="Asia/Beirut" />
    </div>,
  );
}

describe("ExtendButton", () => {
  it("says what it costs, and renders no form until it is opened", () => {
    const root = renderMarkup(
      <ActionResultsProvider>
        <ExtendButton membershipId="membership-1" planName="Basic" payer={PAYER} extension={EXTENSION} timeZone="Asia/Beirut" context=", Basic" />
      </ActionResultsProvider>,
    );
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(["Extend for $81, Basic"]);
    expect(find(root, byTag("form"))).toBeUndefined();
  });
});

describe("ExtendPanelBody", () => {
  it.each([
    ["a closing time", new Date("2027-01-02T08:00:00.000Z"), "2 Jan 2027, until 10:00"],
    ["a midnight end", new Date("2027-01-02T22:00:00.000Z"), "2 Jan 2027, end of day"],
  ])("shows the end now and the end after the payment (%s)", (_name, newEnd, willEnd) => {
    expect(findAll(body({ newEnd }), byTag("dd")).map(textOf)).toEqual(["2 Dec 2026, until 10:00", willEnd]);
  });

  it("sends the membership and the end it shows", () => {
    const root = body();
    expect(find(root, byAttr("name", "membershipId"))?.attrs).toMatchObject({ type: "hidden", value: "membership-1" });
    expect(find(root, byAttr("name", "shownEnd"))?.attrs).toMatchObject({ type: "hidden", value: "2026-12-02T08:00:00.000Z" });
    expect(find(root, byTag("form"))?.attrs.method).toBe("post");
  });

  it("asks how they paid without choosing for the admin", () => {
    const radios = findAll(body(), byAttr("type", "radio"));
    expect(radios.map((radio) => [radio.attrs.name, radio.attrs.value])).toEqual(
      ["CASH", "WHISH", "OMT", "BANK_TRANSFER", "OTHER"].map((method) => ["method", method]),
    );
    expect(radios.filter((radio) => "checked" in radio.attrs)).toEqual([]);
    expect(textOf(find(body(), byAttr("type", "submit"))!)).toBe("Record $81");
  });

  it("promises a receipt only to someone our emails reach", () => {
    expect(textOf(body())).toContain("Sami gets a receipt by email.");
    expect(textOf(body({ payer: { ...PAYER, getsEmail: false } }))).not.toContain("receipt by email");
  });

  it("keeps the button and the receipt sentence in the footer, and everything else above it", () => {
    const root = body();
    const fields = find(root, byAttr("data-slot", "form-fields"))!;
    const footer = find(root, byAttr("data-slot", "form-footer"))!;
    expect(findAll(fields, byTag("dd"))).toHaveLength(2);
    expect(find(fields, byAttr("name", "method"))).toBeDefined();
    expect(find(footer, byAttr("type", "submit"))).toBeDefined();
    expect(textOf(footer)).toBe("Record $81Sami gets a receipt by email.");
  });

  it("asks for the receipt or transaction number and keeps the note behind a button", () => {
    const root = body();
    const label = find(root, byAttr("for", "extend-membership-1-reference"))!;
    expect(textOf(label)).toBe("Receipt or transaction number (optional)");
    expect(find(root, byAttr("name", "reference"))?.attrs["aria-describedby"]).toBeUndefined();
    expect(findAll(root, byTag("button")).map(textOf)).toContain("Add a note (optional)");
    expect(find(root, byAttr("name", "note"))).toBeDefined();
  });
});
