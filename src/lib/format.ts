/** "No. 061": a statement's place in the ThinkPhil 365. */
export function statementNumber(position: number | null | undefined): string | null {
  if (!position) return null;
  return `No. ${String(position).padStart(3, "0")}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;
}

export function formatPoints(value: number): string {
  return value.toLocaleString("en-GB");
}
