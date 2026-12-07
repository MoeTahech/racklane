const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

function words(name: string): string[] {
  return name.split(/\s+/u).filter(Boolean);
}

function firstGrapheme(word: string): string {
  for (const { segment } of graphemes.segment(word)) return segment;
  return "";
}

/** First grapheme of the first and last word ("Sami Khan" → "SK"; one word → one letter). */
export function initials(name: string): string {
  const parts = words(name);
  if (parts.length === 0) return "";
  const first = firstGrapheme(parts[0]);
  const last = parts.length > 1 ? firstGrapheme(parts[parts.length - 1]) : "";
  return (first + last).toUpperCase();
}

/** First name plus last initial ("Sami Khan" → "Sami K."), or the single word. */
export function shortName(name: string): string {
  const parts = words(name);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts[0]} ${firstGrapheme(parts[parts.length - 1]).toUpperCase()}.`;
}
