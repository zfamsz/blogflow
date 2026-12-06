import { NextResponse, connection } from "next/server";
import { getPlan, maxWorkflows } from "@/lib/pro";
import { isTelegramConfigured } from "@/lib/telegram";
import { isMediumConfigured } from "@/lib/medium";

/**
 * Public app settings for the dashboard. Returns booleans only —
 * never secret values.
 */
export async function GET() {
  // Cache Components: read env per request, never prerender this.
  await connection();
  const plan = getPlan();
  return NextResponse.json({
    plan,
    maxWorkflows: maxWorkflows(plan),
    telegramConfigured: isTelegramConfigured(),
    defaultChatConfigured: Boolean(
      process.env.TELEGRAM_CHAT_ID && process.env.TELEGRAM_CHAT_ID.trim() !== ""
    ),
    mediumConfigured: isMediumConfigured(),
  });
}
