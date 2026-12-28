import type { EnvelopeGroup } from "./types";

const MAX_NAME = 40;

/**
 * What's wrong with a group's name, or null. The database's own rules, checked
 * here so the answer is a sentence: present, at most 40 characters as Postgres
 * counts them, and not used twice in a budget, ignoring case.
 */
export function groupNameProblem(
  name: string,
  groups: EnvelopeGroup[],
  exceptId?: string,
): string | null {
  const wanted = name.trim();
  if (!wanted) return "Give the group a name.";
  if ([...wanted].length > MAX_NAME) return `Keep the name to ${MAX_NAME} characters.`;
  const same = (g: EnvelopeGroup) => g.name.trim().toLowerCase() === wanted.toLowerCase();
  if (groups.some((g) => g.id !== exceptId && same(g))) {
    return `There's already a group called ${wanted}.`;
  }
  return null;
}

/** The items in a chosen order. Any the order doesn't know of yet go last. */
export function inOrder<T extends { id: string }>(items: T[], ids: readonly string[]): T[] {
  const place = new Map(ids.map((id, index) => [id, index]));
  const placeOf = (item: T) => place.get(item.id) ?? ids.length;
  return [...items].sort((a, b) => placeOf(a) - placeOf(b));
}

/** The list with one id swapped with its neighbour, or as it was at either end. */
export function nudge(ids: readonly string[], id: string, by: -1 | 1): string[] {
  const next = [...ids];
  const from = next.indexOf(id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}
