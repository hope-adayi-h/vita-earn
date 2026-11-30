/**
 * Sanitizes a user-supplied identifier before interpolating into a PostgREST `.or()` filter.
 * Keeps only letters (including accented), digits, spaces, `-`, `_`, `@`, `.`, `+` up to `maxLen`.
 * Strips PostgREST operators/delimiters (`,`, `(`, `)`, `*`, `:`, `=`, `%`, quotes).
 */
export function sanitizePostgrestValue(raw: string, maxLen = 120): string {
  return (raw || "")
    .trim()
    .slice(0, maxLen)
    .replace(/[^a-zA-Z0-9À-ÿ _@.+\-]/g, "");
}
