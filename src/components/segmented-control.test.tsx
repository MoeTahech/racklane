import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { SegmentedControl, SegmentedControlFallback } from "./segmented-control";

const LENGTHS = [
  { value: 1, label: "1 month" },
  { value: 3, label: "3 months", note: "save 10%" },
  { value: 12, label: "12 months", note: "save 20%", disabled: true },
];

function control() {
  return renderMarkup(
    <SegmentedControl legend="For how long?" name="length" options={LENGTHS} value={3} onChange={() => {}} />,
  );
}

const radios = () => findAll(control(), byTag("input"));

describe("SegmentedControl", () => {
  it("is a fieldset named by a visible legend", () => {
    const [fieldset] = elements(control());
    expect(fieldset.tag).toBe("fieldset");
    const [legend] = elements(fieldset);
    expect(legend.tag).toBe("legend");
    expect(textOf(legend)).toBe("For how long?");
    expect(classesOf(legend)).not.toContain("sr-only");
  });

  it("has one native radio per option, in one group", () => {
    expect(radios().map(({ attrs }) => [attrs.type, attrs.name, attrs.value])).toEqual([
      ["radio", "length", "1"],
      ["radio", "length", "3"],
      ["radio", "length", "12"],
    ]);
  });

  it("checks only the chosen option", () => {
    expect(radios().filter(byAttr("checked")).map(({ attrs }) => attrs.value)).toEqual(["3"]);
  });

  it("keeps a disabled option on the page, as a disabled radio", () => {
    expect(radios().filter(byAttr("disabled")).map(({ attrs }) => attrs.value)).toEqual(["12"]);
    expect(findAll(control(), byTag("label")).map(textOf)).toContain("12 months save 20%");
  });

  it("names each option by its label and note, with a space between them", () => {
    expect(findAll(control(), byTag("label")).map(textOf)).toEqual(["1 month", "3 months save 10%", "12 months save 20%"]);
  });

  it("asks the browser not to restore an old choice, which the page's state wouldn't know about", () => {
    // React writes the attribute in camel case; HTML ignores the case.
    expect(radios().map(({ attrs }) => attrs.autoComplete ?? attrs.autocomplete)).toEqual(["off", "off", "off"]);
  });

  it("hides the radio only visually, so it stays focusable and readable", () => {
    for (const radio of radios()) {
      expect(classesOf(radio)).toEqual(expect.arrayContaining(["opacity-0", "absolute", "inset-0", "size-full"]));
      expect(classesOf(radio)).not.toContain("hidden");
      expect(classesOf(radio)).not.toContain("invisible");
    }
  });

  it("shows the checked option with CSS alone, below the labels, so it also works before the script runs", () => {
    const fills = findAll(control(), byAttr("data-slot", "segment-fill"));
    expect(fills).toHaveLength(LENGTHS.length);
    for (const fill of fills) {
      expect(fill.attrs["aria-hidden"]).toBe("true");
      expect(classesOf(fill)).toEqual(expect.arrayContaining(["invisible", "peer-checked:visible", "-z-10"]));
    }
  });

  it("keeps each label right after its radio, as the rules for forced colours need", () => {
    for (const label of findAll(control(), byTag("label"))) {
      expect(elements(label).map(({ attrs }) => attrs["data-slot"])).toEqual(["segment", "segment-label", "segment-fill"]);
    }
  });

  it("shows focus as a solid offset outline on segments of 54 px", () => {
    const segment = find(control(), byAttr("data-slot", "segment-label"));
    expect(classesOf(segment)).toEqual(
      expect.arrayContaining([
        "min-h-13.5",
        "peer-focus-visible:outline-2",
        "peer-focus-visible:outline-solid",
        "peer-focus-visible:outline-offset-2",
        "peer-focus-visible:outline-ring",
      ]),
    );
  });
});

describe("SegmentedControlFallback", () => {
  const fallback = (labels?: string[]) =>
    renderMarkup(<SegmentedControlFallback legend="For how long?" labels={labels} />);

  it("shows the legend and the labels as plain text", () => {
    const page = fallback(["Just me", "Two of us"]);
    expect(textOf(find(page, byTag("p"))!)).toBe("For how long?");
    expect(findAll(page, byTag("span")).map(textOf)).toEqual(["Just me", "Two of us"]);
    expect(find(page, byTag("input"))).toBeUndefined();
  });

  it("has the control's legend, track and segments, also without labels", () => {
    const [real, empty] = [control(), fallback()].map((page) => {
      const [legend, track] = elements(elements(page)[0]);
      return { legend: classesOf(legend), track: classesOf(track), segment: classesOf(findAll(track, byTag("span"))[0]) };
    });
    expect(empty.legend).toEqual(real.legend);
    expect(empty.track).toEqual(real.track);
    expect(empty.segment.length).toBeGreaterThan(0);
    expect(real.segment).toEqual(expect.arrayContaining(empty.segment));
  });
});
