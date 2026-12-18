import { readFile } from "node:fs/promises";
import postgres from "postgres";
if (!process.env.BETA_DATABASE_URL) throw Error("BETA_DATABASE_URL fehlt");
const sql = postgres(process.env.BETA_DATABASE_URL, {
  max: 1,
  prepare: false,
  connect_timeout: 6,
});
try {
  await sql.begin(async (tx) => {
    await tx.unsafe(
      "set local lock_timeout='3s'; set local search_path=public",
    );
    const [base] =
      await tx`select to_regclass('public.beta_accounts') is not null and to_regclass('public.beta_journals') is not null as valid`;
    if (!base.valid) throw Error("Kein Logbuch-Schema");
    if (process.argv.includes("--apply")) {
      for (const name of ["zucht", "zucht-push"])
        await tx.unsafe(
          await readFile(
            new URL("../db/" + name + ".sql", import.meta.url),
            "utf8",
          ),
        );
    }
    const result =
      await tx`select relname,relrowsecurity, (select count(*) from pg_policy where polrelid=pg_class.oid) as policies from pg_class where relnamespace='public'::regnamespace and relname in ('beta_zucht','beta_zucht_push','beta_zucht_push_sends')`;
    if (
      result.length !== 3 ||
      !result.every((r) => r.relrowsecurity && Number(r.policies) === 0)
    )
      throw Error("Zuchttabellen oder RLS fehlen");
    console.log(result);
  });
} catch (error) {
  console.error(error.code ?? "Schema nicht bereit");
  process.exitCode = 1;
} finally {
  await sql.end();
}
