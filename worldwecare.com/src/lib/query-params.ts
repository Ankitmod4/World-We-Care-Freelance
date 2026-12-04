/**
 * Page numbers and page sizes from a URL.
 *
 * `?limit=abc` reached the database as NaN and `?page=-3` as a negative
 * offset, and both came back as a 500. Anything that isn't a sensible
 * positive whole number counts as not given, so the list's own default
 * applies.
 */
function positiveInt(raw: string | null, max: number): number | undefined {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : undefined;
}

/** How many rows. Lists clamp this further; nothing needs more than 500. */
export const sizeParam = (sp: URLSearchParams, name: string) => positiveInt(sp.get(name), 500);

/** Which page. Capped so page × size stays a number MySQL accepts. */
export const pageParam = (sp: URLSearchParams, name = "page") => positiveInt(sp.get(name), 100_000);
