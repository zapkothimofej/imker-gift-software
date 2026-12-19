import { authorize, database } from "../../../lib/beta";
import { refreshTestPlan } from "../../../lib/premium-test";

export async function POST(request: Request) {
  const key = process.env.REVENUECAT_TEST_KEY;
  if (!key?.startsWith("test_")) return new Response(null, { status: 503 });
  try {
    // Both native journals already authenticate as the same web account.
    const auth = await authorize(request, "web");
    if (!auth.seat) return new Response(null, { status: auth.status });
    const status = await refreshTestPlan(database(), key, auth.seat.id);
    return Response.json({ ...status, key }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
