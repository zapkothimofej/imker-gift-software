export function loadState(): {
  revision: number;
  data: Record<string, unknown>;
} | null;
export function saveState(
  data: Record<string, unknown>,
  expectedRevision: number,
): number;
