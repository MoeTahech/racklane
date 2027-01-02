import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveSearch, SEARCH_DELAY_MS } from "./live-search";

const PATH = "/admin/members";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** A field on the list at `address`, with what it was told to do: the addresses it went to and the texts it was given. */
function searchAt(address: string, typedBefore?: string) {
  const live = new LiveSearch(PATH);
  const went: string[] = [];
  const shown: string[] = [];
  const connect = () =>
    live.connect({
      go(href) {
        went.push(href);
        // As in the browser, the router reports our own navigation too.
        live.navigating(href);
      },
      show: (text) => shown.push(text),
    });
  const disconnect = connect();
  live.arrived(address, typedBefore ?? new URL(address, "http://localhost").searchParams.get("q") ?? "");
  const wait = (ms = SEARCH_DELAY_MS) => vi.advanceTimersByTime(ms);
  return { live, went, shown, wait, connect, disconnect };
}

describe("LiveSearch, typing", () => {
  it("searches once, a moment after the last key, from page 1 and with the filter", () => {
    const { live, went, wait } = searchAt(`${PATH}?status=active&page=3`);
    for (const text of ["m", "ma", "may"]) {
      live.typed(text);
      wait(SEARCH_DELAY_MS - 1);
      expect(went).toEqual([]);
    }
    wait(1);
    expect(went).toEqual([`${PATH}?q=may&status=active`]);
    wait(10_000);
    expect(went).toHaveLength(1);
  });

  it("starts at page 1 of the trainer invites too, also after going to another page of them", () => {
    const { live, went, wait } = searchAt(`${PATH}?invites=2`);
    live.typed("may");
    wait();
    expect(went).toEqual([`${PATH}?q=may`]);
    live.navigating(`${PATH}?q=may&invites=3#trainer-invites`);
    live.typed("maya");
    wait();
    expect(went.at(-1)).toBe(`${PATH}?q=maya`);
  });

  it("never touches the field for its own answers, however late they are", () => {
    const { live, went, shown, wait } = searchAt(PATH);
    live.typed("may");
    wait();
    live.typed("maya");
    live.arrived(`${PATH}?q=may`, "maya");
    wait();
    expect(went).toEqual([`${PATH}?q=may`, `${PATH}?q=maya`]);
    // The first answer once more, after the second search was sent.
    live.arrived(`${PATH}?q=may`, "maya");
    live.arrived(`${PATH}?q=maya`, "maya");
    expect(shown).toEqual([]);
  });

  it("goes nowhere for a text the list shows already, spaces around it aside", () => {
    const { live, went, wait } = searchAt(`${PATH}?q=may`);
    for (const text of ["may ", "  may", "may"]) {
      live.typed(text);
      wait();
      live.search(text);
    }
    live.typed("maya");
    live.typed("may");
    wait();
    expect(went).toEqual([]);
  });

  it("compares with the search that is on its way, not with the page still on screen", () => {
    const { live, went, wait } = searchAt(PATH);
    live.typed("m");
    wait();
    // Deleted again before the answer: the page still shows everyone, but would show "m" in a moment.
    live.typed("");
    wait();
    expect(went).toEqual([`${PATH}?q=m`, PATH]);
  });

  it("searches at once on Enter and when cleared, and only once", () => {
    const { live, went, wait } = searchAt(`${PATH}?status=frozen`);
    live.typed("may");
    live.search("may");
    expect(went).toEqual([`${PATH}?q=may&status=frozen`]);
    live.search("");
    expect(went.at(-1)).toBe(`${PATH}?status=frozen`);
    wait();
    expect(went).toHaveLength(2);
  });

  it("searches for what was typed before the script ran", () => {
    const { went, shown, wait } = searchAt(PATH, "may");
    wait();
    expect(went).toEqual([`${PATH}?q=may`]);
    expect(shown).toEqual([]);
  });
});

describe("LiveSearch, composing a word", () => {
  it("searches the unfinished word after the wait, and not again when it is finished as it stands", () => {
    const { live, went, shown, wait } = searchAt(PATH);
    live.compositionStarted();
    for (const text of ["m", "ma", "may"]) live.typed(text, true);
    wait(SEARCH_DELAY_MS - 1);
    expect(went).toEqual([]);
    wait(1);
    expect(went).toEqual([`${PATH}?q=may`]);
    live.arrived(`${PATH}?q=may`, "may");
    live.compositionEnded("may");
    wait();
    live.typed("maya", false);
    wait();
    expect(went).toEqual([`${PATH}?q=may`, `${PATH}?q=maya`]);
    expect(shown).toEqual([]);
  });

  it("searches what the finished word became", () => {
    const { live, went, wait } = searchAt(PATH);
    live.compositionStarted();
    live.typed("man", true);
    wait();
    live.compositionEnded("mañ");
    wait();
    expect(went).toEqual([`${PATH}?q=man`, `${PATH}?q=ma%C3%B1`]);
  });

  it("does nothing on Enter but let the word end, and searches at once on the next Enter", () => {
    const { live, went, wait } = searchAt(PATH);
    live.compositionStarted();
    live.typed("may", true);
    live.submitted("may");
    expect(went).toEqual([]);
    live.compositionEnded("may");
    live.submitted("may");
    expect(went).toEqual([`${PATH}?q=may`]);
    wait();
    expect(went).toHaveLength(1);
  });

  it("puts another address's text into the field only once the word is finished", () => {
    const { live, went, shown, wait } = searchAt(`${PATH}?q=lea`);
    live.compositionStarted();
    live.typed("lea may", true);
    live.navigating(`${PATH}?q=omar&status=active`);
    live.arrived(`${PATH}?q=omar&status=active`, "lea may");
    wait(10_000);
    expect(shown).toEqual([]);
    live.compositionEnded("lea may");
    expect(shown).toEqual(["omar"]);
    wait(10_000);
    expect(went).toEqual([]);
  });

  it("forgets that text when the admin types on, and searches with the new filter", () => {
    const { live, went, shown, wait } = searchAt(PATH);
    live.compositionStarted();
    live.typed("ma", true);
    live.navigating(`${PATH}?status=active`);
    live.typed("may", true);
    live.compositionEnded("may");
    wait();
    expect(went).toEqual([`${PATH}?q=may&status=active`]);
    expect(shown).toEqual([]);
  });

  it("knows of a composition that began before the script ran", () => {
    const { live, shown } = searchAt(PATH, "m");
    live.typed("ma", true);
    live.drop();
    expect(shown).toEqual([]);
  });

  it("doesn't take the word for unfinished when the list comes back after another page", () => {
    const { live, shown, connect, disconnect } = searchAt(`${PATH}?q=may`);
    live.compositionStarted();
    live.typed("maya", true);
    live.navigating(`${PATH}/some-id`);
    disconnect();
    connect();
    live.arrived(`${PATH}?q=may`, "maya");
    expect(shown).toEqual(["may"]);
  });
});

describe("LiveSearch, other navigations", () => {
  it("drops a waiting search when a filter is chosen, although its answer isn't there yet", () => {
    const { live, went, shown, wait } = searchAt(PATH);
    live.typed("may");
    live.navigating(`${PATH}?status=active`);
    wait(10_000);
    expect(went).toEqual([]);
    // The field says what the list will show.
    expect(shown).toEqual([""]);
    live.arrived(`${PATH}?status=active`, "");
    expect(shown).toEqual([""]);
  });

  it("does so for the filter that is chosen already, whose address changes nothing", () => {
    const { live, went, shown, wait } = searchAt(`${PATH}?q=lea&status=active`);
    live.typed("lea h");
    live.navigating(`${PATH}?q=lea&status=active`);
    wait(10_000);
    expect(went).toEqual([]);
    expect(shown).toEqual(["lea"]);
  });

  it("keeps the new filter in a search typed before its answer, and leaves that text alone", () => {
    const { live, went, shown, wait } = searchAt(PATH);
    live.navigating(`${PATH}?status=active`);
    shown.length = 0;
    live.typed("m");
    live.arrived(`${PATH}?status=active`, "m");
    expect(shown).toEqual([]);
    wait();
    expect(went).toEqual([`${PATH}?q=m&status=active`]);

    live.navigating(`${PATH}?q=m&status=frozen`);
    live.typed("ma");
    wait();
    expect(went.at(-1)).toBe(`${PATH}?q=ma&status=frozen`);
  });

  it("takes the text of an address reached with Back or a link", () => {
    const { live, shown } = searchAt(`${PATH}?q=maya`);
    live.navigating(`http://localhost:3000${PATH}?q=lea&status=ended`);
    expect(shown).toEqual(["lea"]);
    // One nobody reported.
    live.arrived(`${PATH}?q=omar`, "lea");
    expect(shown).toEqual(["lea", "omar"]);
  });

  it("doesn't call the admin back from a page they are leaving for, and shows the list's text on return", () => {
    const { live, went, shown, wait, connect, disconnect } = searchAt(`${PATH}?q=may`);
    live.typed("maya");
    live.navigating(`${PATH}/some-id`);
    live.typed("maya h");
    wait(10_000);
    live.search("maya h");
    expect(went).toEqual([]);

    disconnect();
    connect();
    live.arrived(`${PATH}?q=may`, "maya h");
    expect(shown).toEqual(["may"]);
    live.typed("maya");
    wait();
    expect(went).toEqual([`${PATH}?q=maya`]);
  });

  it("drops a waiting search with its text when another form takes over, and when the list is hidden", () => {
    const { live, went, shown, wait, disconnect } = searchAt(`${PATH}?q=may`);
    live.typed("maya");
    live.drop();
    expect(shown).toEqual(["may"]);
    live.typed("maya");
    disconnect();
    wait(10_000);
    expect(went).toEqual([]);
  });
});
