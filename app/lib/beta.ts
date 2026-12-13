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
  const userId = identity.userId;
  const [user, session] = await Promise.all([
    clerk.users.getUser(userId),
    clerk.sessions.getSession(identity.sessionId),
  ]);
  if (
    session.status !== "active" ||
    session.userId !== userId ||
    user.banned ||
    user.locked
  )
    return { status: 401 };
  const email = user.primaryEmailAddress;
  if (email?.verification?.status !== "verified") return { status: 403 };
  const seat = await activate(userId, email.emailAddress, platform);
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
