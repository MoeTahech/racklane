let segmenter: Intl.Segmenter | null | undefined;

/** Built on first use: Intl.Segmenter is missing in some supported browsers (Firefox before 125). */
function graphemeSegmenter(): Intl.Segmenter | null {
  if (segmenter === undefined) {
    segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;
  }
  return segmenter;
}

function words(name: string): string[] {
  return name.split(/\s+/u).filter(Boolean);
}

function firstGrapheme(word: string): string {
  const graphemes = graphemeSegmenter();
  if (!graphemes) return Array.from(word)[0] ?? "";
  for (const { segment } of graphemes.segment(word)) return segment;
  return "";
}

function graphemeCount(text: string): number {
  const graphemes = graphemeSegmenter();
  return graphemes ? [...graphemes.segment(text)].length : Array.from(text).length;
}

/**
 * Locale-independent uppercase (server and browser must agree), kept only while it stays one
 * grapheme: "ß" would become "SS" and "ﬁ" "FI".
 */
function upperInitial(grapheme: string): string {
  const upper = grapheme.toUpperCase();
  return graphemeCount(upper) === 1 ? upper : grapheme;
}

function initialOf(word: string): string {
  return upperInitial(firstGrapheme(word));
}

/** First grapheme of the first and last word ("Sami Khan" → "SK"; one word → one letter). */
export function initials(name: string): string {
  const parts = words(name);
  if (parts.length === 0) return "";
  const first = initialOf(parts[0]);
  const last = parts.length > 1 ? initialOf(parts[parts.length - 1]) : "";
  return first + last;
}

/** The first word of the name, for a sentence about someone ("Sami gets a receipt by email."). */
export function firstName(name: string): string {
  return words(name)[0] ?? "";
}

/** First name plus last initial ("Sami Khan" → "Sami K."), or the single word. */
export function shortName(name: string): string {
  const parts = words(name);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts[0]} ${initialOf(parts[parts.length - 1])}.`;
}
