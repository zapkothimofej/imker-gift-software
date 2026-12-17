import type postgres from "postgres";

export class ZuchtConflict extends Error {}

export type ZuchtState = {
  revision: number;
  data: Record<string, unknown> | null;
  updatedAt: string | null;
};

type Row = {
  revision: number;
  data: Record<string, unknown>;
  updated_at: Date;
};

function state(row: Row | undefined): ZuchtState {
  if (!row) return { revision: 0, data: null, updatedAt: null };
  return {
    revision: row.revision,
    data: row.data,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function readZucht(
  sql: postgres.Sql,
  accountId: string,
): Promise<ZuchtState> {
  const [row] = await sql<Row[]>`
    select revision, data, updated_at from beta_zucht where account_id=${accountId}`;
  return state(row);
}

// Atomic compare-and-swap: succeeds only if the stored revision equals
// expectedRevision (0 = no row yet), otherwise throws ZuchtConflict.
export async function writeZucht(
  sql: postgres.Sql,
  accountId: string,
  expectedRevision: number,
  data: Record<string, unknown>,
): Promise<ZuchtState> {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
    throw new ZuchtConflict();
  const json = JSON.stringify(data);
  const [row] =
    expectedRevision === 0
      ? await sql<Row[]>`
        insert into beta_zucht(account_id, revision, data)
        values(${accountId}, 1, ${json}::text::jsonb)
        on conflict(account_id) do nothing
        returning revision, data, updated_at`
      : await sql<Row[]>`
        update beta_zucht set data=${json}::text::jsonb, revision=revision+1, updated_at=now()
        where account_id=${accountId} and revision=${expectedRevision}
        returning revision, data, updated_at`;
  if (!row) throw new ZuchtConflict();
  return state(row);
}
