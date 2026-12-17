export type ZuchtRecord = Record<string, unknown>;
export type SyncDirection = "same" | "upload" | "download" | "conflict";

function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  )
    return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return (
      a.length === other.length &&
      a.every((value, index) => equal(value, other[index]))
    );
  }
  const left = a as ZuchtRecord;
  const right = b as ZuchtRecord;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every(
    (key) => Object.hasOwn(right, key) && equal(left[key], right[key]),
  );
}

/**
 * Decides how a record must be synced. `null` means the record is missing on that side.
 * With a base, a record missing on one side is a conflict, never a silent deletion.
 */
export function direction(
  local: ZuchtRecord | null,
  remote: ZuchtRecord | null,
  base: ZuchtRecord | null,
): SyncDirection {
  if (equal(local, remote)) return "same";

  if (base === null) {
    if (remote === null) return "upload";
    if (local === null) return "download";
    return "conflict";
  }

  if (local === null || remote === null) return "conflict";
  if (equal(local, base)) return "download";
  if (equal(remote, base)) return "upload";
  return "conflict";
}
