const LOME_TZ = "Africa/Lome";

export function formatDateLome(
  input: string | number | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!input) return "—";
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: LOME_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...options,
  }).format(d);
}

export function formatDateTimeLome(
  input: string | number | Date | null | undefined
): string {
  return formatDateLome(input, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTimeLome(
  input: string | number | Date | null | undefined
): string {
  if (!input) return "—";
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: LOME_TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
