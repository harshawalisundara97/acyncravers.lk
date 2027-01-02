/** Most words of one search that reach the database; the rest are ignored. */
export const MAX_SEARCH_WORDS = 10;

/** The different words of a search, in the order typed. */
export function searchWords(q: string): string[] {
  const words = q.split(/\s+/).filter(Boolean);
  const lower = words.map((word) => word.toLowerCase());
  return words.filter((_, i) => lower.indexOf(lower[i]) === i).slice(0, MAX_SEARCH_WORDS);
}

type Contains = { contains: string; mode: "insensitive" };

/** Prisma `AND` list for a text search: every word must be in one of the fields, in any order. */
export function matchEveryWord<T>(q: string, fields: (contains: Contains) => T[]): { OR: T[] }[] {
  return searchWords(q).map((word) => ({ OR: fields({ contains: word, mode: "insensitive" }) }));
}

/** What to look for in a phone number: the word as typed and, as numbers are stored as `+947…`, one typed `07…` or with dashes in that form. */
export function phoneMatches(contains: Contains): Contains[] {
  const digits = contains.contains.replace(/-/g, "");
  if (!/^\+?\d+$/.test(digits)) return [contains];
  const stored = digits.replace(/^0(?=7)/, "+94");
  return stored === contains.contains ? [contains] : [contains, { ...contains, contains: stored }];
}
