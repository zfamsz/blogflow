import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";

/** Run history, newest first. Query: ?limit=20 (default 20, max 100). */
export async function GET(req: Request) {
  const limit = Math.min(
    Math.max(
      parseInt(new URL(req.url).searchParams.get("limit") || "20", 10) || 20,
      1
    ),
    100
  );
  const store = await readStore();
  return NextResponse.json({ runs: store.runs.slice(0, limit) });
}
