import type postgres from "postgres";

export async function roster(sql: postgres.Sql, actor: string) {
  return sql<{ id: string; email: string; mine: boolean }[]>`
 select a.id,a.email,t.owner_id=${actor} as mine from beta_zucht_team t
 join beta_accounts a on a.id=case when t.owner_id=${actor} then t.member_id else t.owner_id end
 where t.owner_id=${actor} or t.member_id=${actor} order by a.email`;
}
export async function grant(sql: postgres.Sql, actor: string, email: string) {
  const rows = await sql`insert into beta_zucht_team(owner_id,member_id)
 select ${actor},id from beta_accounts where email=${email.trim().toLowerCase()} and id<>${actor}
 and clerk_user_id is not null and activated_at is not null
 on conflict do nothing returning member_id`;
  return rows.length === 1;
}
export async function revoke(sql: postgres.Sql, actor: string, member: string) {
  await sql`delete from beta_zucht_team where owner_id=${actor} and member_id=${member}`;
}
export async function sharedState(
  sql: postgres.Sql,
  actor: string,
  owner: string,
  write?: { revision: number; data: unknown },
) {
  // Serialize changes with revocation. No account data is returned without a current grant.
  return sql.begin(async (tx) => {
    const [grant] =
      await tx`select member_id from beta_zucht_team where owner_id=${owner} and member_id=${actor} for share`;
    if (!grant) return { status: 403 };
    if (!write) {
      const [state] =
        await tx`select revision,data from beta_zucht where account_id=${owner}`;
      return state ? { status: 200, state } : { status: 404 };
    }
    const [updated] =
      await tx`update beta_zucht set revision=revision+1,updated_at=now(),data=${JSON.stringify(write.data)}::text::jsonb
 where account_id=${owner} and revision=${write.revision} returning revision`;
    return updated ? { status: 200, state: updated } : { status: 409 };
  });
}
