type Control = { type: string; value: string; checked?: boolean; validity?: { badInput: boolean } };

/**
 * Whether somebody has filled in any of these fields. A date typed halfway counts: its value is still empty then, and the
 * browser only says so as a bad input. Hidden fields are the page's own.
 */
export function isFilledIn(controls: Iterable<Control>): boolean {
  return Array.from(controls).some(({ type, value, checked, validity }) => {
    if (type === "hidden") return false;
    if (type === "checkbox" || type === "radio") return checked === true;
    return value !== "" || validity?.badInput === true;
  });
}
