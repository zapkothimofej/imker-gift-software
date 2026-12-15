import { createClerkClient } from "@clerk/backend";
import postgres from "postgres";
import { readFile } from "node:fs/promises";

if (!process.env.BETA_DATABASE_URL) throw new Error("BETA_DATABASE_URL fehlt");
const sql = postgres(process.env.BETA_DATABASE_URL, { max: 1, prepare: false });
try {
  const cmd = process.argv[2];
  if (cmd === "init")
    await sql.unsafe(
      await readFile(new URL("../db/beta.sql", import.meta.url), "utf8"),
    );
  else if (cmd === "add") {
    const rows = (await readFile(process.argv[3], "utf8"))
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const [platform, email, ...extra] = line
          .trim()
          .toLowerCase()
          .split(",")
          .map((x) => x.trim());
        if (
          extra.length ||
          !["ios", "android"].includes(platform) ||
          !email ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        )
          throw new Error("Format pro Zeile z. B. ios,name@example.org");
        return { platform, email };
      });
    await sql.begin(async (tx) => {
      await tx`lock table beta_accounts in share row exclusive mode`;
      for (const { email, platform } of rows) {
        const [old] =
          await tx`select platform from beta_accounts where email=${email}`;
        if (old?.platform === platform) continue;
        if (old && old.platform !== "web")
          throw new Error(
            "Eine Adresse ist für beide Plattformen eingetragen.",
          );
        const result = await tx`insert into beta_accounts(email,platform,seat)
          select ${email},${platform},n from generate_series(1,15) n
          where not exists(select 1 from beta_accounts where platform=${platform} and seat=n)
          order by n limit 1
          on conflict(email) do update set platform=excluded.platform,seat=excluded.seat
          where beta_accounts.platform='web'`;
        if (!result.count)
          throw new Error("Keine freien Plätze für " + platform);
      }
    });
  } else if (cmd === "provision") {
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) throw new Error("CLERK_SECRET_KEY fehlt");
    const clerk = createClerkClient({ secretKey });
    const rows =
      await sql`select id,email from beta_accounts where clerk_user_id is null`;
    for (const row of rows) {
      const { data } = await clerk.users.getUserList({
        emailAddress: [row.email],
      });
      const user =
        data[0] ??
        (await clerk.users.createUser({
          emailAddress: [row.email],
          skipPasswordRequirement: true,
        }));
      if (user.primaryEmailAddress?.emailAddress.toLowerCase() !== row.email)
        throw new Error("Primäre Adresse weicht ab");
      await sql`update beta_accounts set clerk_user_id=${user.id} where id=${row.id} and clerk_user_id is null`;
    }
  } else if (cmd !== "status")
    throw new Error("init | add <Datei> | provision | status");
  console.table(
    await sql`select platform,count(*) as reserved,count(activated_at) as activated from beta_accounts group by platform`,
  );
} finally {
  await sql.end();
}
