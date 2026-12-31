/**
 * Normalize provider catalogue flags without treating arbitrary non-empty
 * strings (for example "false") as truthy booleans.
 *
 * Missing or unrecognized values remain non-blocking to preserve providers
 * whose catalogue responses omit these optional fields.
 */
const normalizedFlag = (value: unknown): string =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

export const isExplicitlyDisabled = (value: unknown): boolean => {
  const normalized = normalizedFlag(value);
  return value === true || value === 1 || normalized === "true" || normalized === "1";
};

export const isExplicitlyInactive = (value: unknown): boolean => {
  const normalized = normalizedFlag(value);
  return value === false || value === 0 || normalized === "false" || normalized === "0";
};
