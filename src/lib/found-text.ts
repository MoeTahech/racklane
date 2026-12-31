/** How many a search found, in words: "3 people found", "1 person found", "No people found". */
export function foundText(count: number, one: string, many: string): string {
  return `${count === 0 ? "No" : count} ${count === 1 ? one : many} found`;
}
