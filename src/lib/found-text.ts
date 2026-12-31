/** A count that says what it counts: "5 people", "1 person". */
export function countText(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** How many a search found, in words: "3 people found", "1 person found", "No people found". */
export function foundText(count: number, one: string, many: string): string {
  return `${count === 0 ? `No ${many}` : countText(count, one, many)} found`;
}
