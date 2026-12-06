import { NextResponse, connection } from "next/server";
import { runAllWorkflows } from "@/lib/engine/runner";

/**
 * Alias of /api/cron/run — same generic engine run, kept so the
 * blog-focused cron path from the original brief still works.
 */
export async function GET(req: Request) {
  // Cache Components: run this handler per request, never prerender it.
  await connection();
  const secret = process.env.CRON_SECRET;
  if (secret && secret.trim() !== "") {
    const url = new URL(req.url);
    const auth = req.headers.get("authorization") || "";
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const querySecret = url.searchParams.get("secret") || "";
    if (bearer !== secret && querySecret !== secret) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }
  const results = await runAllWorkflows();
  return NextResponse.json({ ok: true, results });
}
