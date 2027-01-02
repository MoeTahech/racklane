import { listHref } from "@/lib/list-href";

/** How long after the last key a search starts. */
export const SEARCH_DELAY_MS = 250;

type SearchField = {
  /** Goes to the address of the list searched for `text`. */
  go: (href: string, text: string) => void;
  /** Puts the text of an address the admin reached another way into the field. */
  show: (text: string) => void;
};

type ListAddress = { path: string; text: string; keep: Record<string, string> };

function parseAddress(address: string): ListAddress {
  const url = new URL(address, "http://localhost");
  const { q = "", ...keep } = Object.fromEntries(url.searchParams);
  // A new search starts at page 1, also of the trainer invites, whose page has its own name.
  delete keep.page;
  delete keep.invites;
  return { path: url.pathname, text: q.trim(), keep };
}

/**
 * What a list's search field does with typing and with navigations, without the DOM. The field owns its text: an
 * answer to a search never changes it. Everything is compared with the address the list is on or already going to,
 * since a slow answer leaves the page behind what was asked for.
 */
export class LiveSearch {
  private field: SearchField | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private at: ListAddress | null = null;
  /** The latest navigation is our own search, so what arrives is at most older than the field. */
  private own = false;
  /** This class is starting a navigation right now. */
  private starting = false;
  /** The admin follows a link to another page; the list stays mounted in a hidden `<Activity>`. */
  private leaving = false;
  /** The keyboard is still composing a word. Android's do so for every word, so it is searched like any other text. */
  private composing = false;
  /** The text of an address that waits for the composition to end, since writing into the field would break it off. */
  private held: string | null = null;

  constructor(private readonly path: string) {}

  /** Connects the field; the returned function drops a waiting search and disconnects it. */
  connect(field: SearchField): () => void {
    this.field = field;
    return () => {
      this.cancel();
      this.field = null;
      this.composing = false;
      this.held = null;
    };
  }

  /** The field's text changed, composed or not: searches once it stays the same for a moment. */
  typed(text: string, composing = this.composing): void {
    this.cancel();
    this.composing = composing;
    // Typed after the navigation whose text waits, so it is newer.
    this.held = null;
    if (text.trim() !== this.at?.text) this.timer = setTimeout(() => this.search(text), SEARCH_DELAY_MS);
  }

  compositionStarted(): void {
    this.composing = true;
  }

  compositionEnded(text: string): void {
    this.composing = false;
    if (this.held === null) return this.typed(text);
    const held = this.held;
    this.held = null;
    this.field?.show(held);
  }

  /** The form was submitted: searches at once. Enter during a composition only ends the composition. */
  submitted(text: string): void {
    if (!this.composing) this.search(text);
  }

  /** Searches at once, unless the list shows this text already or is about to. */
  search(text: string): void {
    this.cancel();
    const next = text.trim();
    if (!this.at || !this.field || this.leaving || next === this.at.text) return;
    this.at = { ...this.at, text: next };
    this.own = true;
    this.starting = true;
    try {
      this.field.go(listHref(this.path, { q: next, ...this.at.keep }), next);
    } finally {
      this.starting = false;
    }
  }

  private cancel(): void {
    clearTimeout(this.timer);
  }

  private show(text: string): void {
    if (this.composing) this.held = text;
    else this.field?.show(text);
  }

  /** Drops a search that waits, and its text with it, because something else decides where the page goes. */
  drop(): void {
    this.cancel();
    if (this.at) this.show(this.at.text);
  }

  /**
   * A navigation starts. If it isn't ours, a link or Back wins over a waiting search, and the next search builds on its
   * address, so it can't undo a filter whose answer isn't there yet.
   */
  navigating(address: string): void {
    if (this.starting) return;
    this.cancel();
    this.own = false;
    const next = parseAddress(address);
    this.leaving = next.path !== this.path;
    if (this.leaving) return;
    this.at = next;
    this.show(next.text);
  }

  /** The page shows the list of `address`, for the first time, after a navigation, or again after another page. */
  arrived(address: string, fieldText: string): void {
    const next = parseAddress(address);
    if (this.at === null) {
      this.at = next;
      // What was typed before the script ran.
      this.typed(fieldText);
      return;
    }
    if (this.own && !this.leaving) return;
    const show = this.leaving || next.text !== this.at.text;
    this.at = next;
    this.leaving = false;
    this.own = false;
    if (show) {
      this.cancel();
      this.show(next.text);
    }
  }
}
