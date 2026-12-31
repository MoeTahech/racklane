/** Whether a search for `query` finds `text`, as the lists' own search does: anywhere in it, whatever its case. */
export function matchesQuery(text: string, query = ""): boolean {
  const wanted = query.trim().toLowerCase();
  return wanted !== "" && text.toLowerCase().includes(wanted);
}

/** `text` with every part that matches the search marked, whatever its case. Forced colours keep the browser's own mark. */
export function HighlightedText({ text, query = "" }: { text: string; query?: string }) {
  const wanted = query.trim();
  if (!wanted) return text;
  const pattern = new RegExp(`(${wanted.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")})`, "giu");
  // `split` with a group puts the matches at the odd places.
  return text.split(pattern).map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="font-bold text-link not-forced-colors:bg-transparent">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
