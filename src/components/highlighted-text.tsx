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
