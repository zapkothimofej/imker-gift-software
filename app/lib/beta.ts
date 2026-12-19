import { createClerkClient } from "@clerk/backend";
import postgres from "postgres";

let pool: ReturnType<typeof postgres> | undefined;
export function database() {
  const url = process.env.BETA_DATABASE_URL;
  if (!url) throw new Error("Missing beta database");
  return (pool ??= postgres(url, {
    max: 3,
    prepare: false,
    connect_timeout: 5,
    idle_timeout: 10,
  }));
}

export function clerkClient() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) throw new Error("Missing Clerk key");
  return createClerkClient({
    secretKey,
    publishableKey: process.env.CLERK_PUBLISHABLE_KEY,
  });
}

async function webAccount(userId: string, address: string, stillActive: () => Promise<boolean>) {
  const sql = database();
  const email = address.trim().toLowerCase();
  // A refresh should be read-only. Never attach a journal by email alone,
  // even when an existing beta seat has not yet been linked to its owner.
  const [existing] = await sql`select id,email,activated_at from beta_accounts
    where clerk_user_id=${userId} and email=${email}`;
  if (existing?.activated_at) return { id: existing.id as string, email };
  try {
    // A second device may have authenticated just before deletion. Serialize only
    // provisioning and deletion, then recheck its session before creating a row.
    return await sql.begin(async tx => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
      if (!await stillActive()) return null;
      const [account] = await tx`insert into beta_accounts(email,platform,clerk_user_id,activated_at)
        values(${email},'web',${userId},now())
        on conflict(clerk_user_id) do update set activated_at=coalesce(beta_accounts.activated_at,now())
        where beta_accounts.email=excluded.email returning id`;
      return account ? { id: account.id as string, email } : null;
    });
  } catch (error) {
    if (error instanceof postgres.PostgresError && error.code === "23505") return null;
    throw error;
  }
}

export async function activate(
  userId: string,
  email: string,
  platform: string,
) {
  const sql = database();
  const [seat] =
    await sql`update beta_accounts set activated_at=coalesce(activated_at,now())
    where clerk_user_id=${userId} and email=${email.trim().toLowerCase()} and platform=${platform} returning id,email`;
  return seat ? { id: seat.id as string, email: seat.email as string } : null;
}

// A signed token can outlive the account on another device. Only a missing
// identity is a sign-out. Network and provider failures must stay retryable.
function missingIdentity(error: unknown) {
  if (error instanceof Error && "status" in error && error.status === 404) return null;
  throw error;
}

export async function authorize(
  request: Request,
  platform: string,
  remove = false,
  clerk = clerkClient(),
) {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return { status: 401 };
  const state = await clerk.authenticateRequest(
    new Request(request.url, { headers: { authorization: auth } }),
    { acceptsToken: "session_token" },
  );
  const identity = state.toAuth();
  if (!identity?.userId || !identity.sessionId || identity.actor)
    return { status: 401 };
  const { userId, sessionId } = identity;
  const [user, session] = await Promise.all([
    clerk.users.getUser(userId).catch(missingIdentity),
    clerk.sessions.getSession(sessionId).catch(missingIdentity),
  ]);
  if (
    !user || !session || session.status !== "active" ||
    session.userId !== userId ||
    user.banned ||
    user.locked
  )
    return { status: 401 };
  const email = user.primaryEmailAddress;
  if (email?.verification?.status !== "verified") return { status: 403 };
  if (platform === "web" && request.headers.get("x-medova-user") !== userId)
    return { status: 403 };
  // Never create a journal or attach one by email when deleting a shared account.
  if (platform === "web" && remove) {
    if (request.headers.get("x-confirm-account-deletion") !== userId) return { status: 403 };
    const sql = database();
    await sql.begin(async tx => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
      await tx`delete from beta_accounts where clerk_user_id=${userId}`;
      await clerk.users.deleteUser(userId);
    });
    return { status: 200 };
  }
  const seat = platform === "web"
    ? await webAccount(userId, email.emailAddress, async () => {
        const current = await clerk.sessions.getSession(sessionId).catch(missingIdentity);
        return current?.status === "active" && current.userId === userId;
      })
    : await activate(userId, email.emailAddress, platform);
  if (!seat) return { status: 403 };
  if (remove) {
    const sql = database();
    await sql.begin(async (tx) => {
      const result =
        await tx`delete from beta_accounts where id=${seat.id} and clerk_user_id=${userId}`;
      if (!result.count) throw new Error("Seat missing");
      await clerk.users.deleteUser(userId);
    });
  }
  return { status: 200, seat };
}

// A single conditional update also enforces the limit for simultaneous uploads.
export async function reserveDictation(accountId: string) {
  const sql = database();
  const result = await sql`
    update beta_accounts
    set dictation_day = (now() at time zone 'UTC')::date,
        dictation_count = case when dictation_day = (now() at time zone 'UTC')::date
          then dictation_count + 1 else 1 end
    where id = ${accountId} and (
      dictation_day is distinct from (now() at time zone 'UTC')::date
      or dictation_count < 15
    )`;
  return result.count === 1;
}
