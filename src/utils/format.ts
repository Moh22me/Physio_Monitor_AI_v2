export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export const dash = (v: number | null | undefined, digits = 0, suffix = ""): string =>
  v === null || v === undefined ? "--" : `${v.toFixed(digits)}${suffix}`;

/**
 * Patient identifiers are short in the local build (PT-001) but can be UUIDs
 * when they come from an API. Show the short form, never a raw UUID.
 */
export function shortPatientId(id: string | null | undefined): string {
  if (!id) return "";
  const value = String(id).trim();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuid.test(value)) return value.slice(0, 4).toUpperCase();
  return value.length > 14 ? value.slice(0, 12) : value;
}

/** True when the identifier is a machine id that should not be read out loud. */
export const isOpaqueId = (id: string | null | undefined): boolean =>
  !!id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id).trim());
