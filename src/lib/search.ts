/** Most words of one search that reach the database; the rest are ignored. */
export const MAX_SEARCH_WORDS = 10;

/** The different words of a search, in the order typed. */
export function searchWords(q: string): string[] {
  const words = q.split(/\s+/).filter(Boolean);
  const lower = words.map((word) => word.toLowerCase());
  return words.filter((_, i) => lower.indexOf(lower[i]) === i).slice(0, MAX_SEARCH_WORDS);
}

/** Prisma `AND` list for a text search: every word must be in one of the fields, in any order. */
export function matchEveryWord<T>(q: string, fields: (contains: { contains: string; mode: "insensitive" }) => T[]): { OR: T[] }[] {
  return searchWords(q).map((word) => ({ OR: fields({ contains: word, mode: "insensitive" }) }));
}
