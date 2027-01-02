/** What answers a click itself, so that a click on it never opens the row. */
const ANSWERS_ITSELF = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "[contenteditable]",
  "[role=button]",
  "[role=menu]",
  "[role=dialog]",
  "[role=alertdialog]",
].join(", ");

type Keys = Pick<MouseEvent, "button" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "defaultPrevented">;

/** An element, as far as this needs to know it. */
type Place = Pick<Element, "closest">;

/** The row around a place that doesn't answer a click itself. */
function plainRow(place: Place | null): Element | null {
  return place && !place.closest(ANSWERS_ITSELF) ? place.closest("tr") : null;
}

/** The row that a click is meant for: pressed and released in the same one, and both times beside its links and controls. */
export function clickedRow(pressedOn: Place | null, releasedOn: Place | null): Element | null {
  const row = plainRow(releasedOn);
  return row !== null && row === plainRow(pressedOn) ? row : null;
}

/**
 * What a click in a row does: `open` its page, open it in a `new-tab` (Ctrl or Cmd, as on a link), or nothing, when it ends a
 * text selection or is a click of another kind.
 */
export function rowClickAction(click: Keys, endsSelection: boolean): "open" | "new-tab" | null {
  if (click.defaultPrevented || click.button !== 0 || click.altKey || click.shiftKey || endsSelection) return null;
  return click.ctrlKey || click.metaKey ? "new-tab" : "open";
}
