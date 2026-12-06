import { NextResponse, connection } from "next/server";
import { runAllWorkflows } from "@/lib/engine/runner";

/**
 * Vercel Cron entry point — runs every enabled workflow.
 * Configure in vercel.json (currently once a day; Vercel Hobby cron
 * is limited to 1 run/day — see README).
 *
 * Auth: if CRON_SECRET is set, the request must carry it as a Bearer
 * token (Vercel Cron sends it automatically) or as ?secret=. If
 * CRON_SECRET is not set, the endpoint is open — set it in production.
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
