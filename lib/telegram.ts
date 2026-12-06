const TELEGRAM_API = "https://api.telegram.org";

export function getTelegramToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return token && token.trim() !== "" ? token.trim() : null;
}

export function isTelegramConfigured(): boolean {
  return getTelegramToken() !== null;
}

/**
 * Send a message via the Telegram Bot API.
 *
 * chatId may be a channel @username, a group id (-100...), or a personal
 * chat id. The bot must be an admin of the channel/group, or the user must
 * have started the bot (personal chat), before this works.
 */
export async function sendTelegramMessage(
  chatId: string,
  text: string
): Promise<void> {
  const token = getTelegramToken();
  if (!token) {
    throw new Error(
      "TELEGRAM_BOT_TOKEN belum diatur. Buat bot lewat @BotFather lalu isi env TELEGRAM_BOT_TOKEN."
    );
  }
  const res = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: false,
    }),
  });
  if (!res.ok) {
    let detail = "";
    try {
      const data = (await res.json()) as { description?: string };
      detail = data.description ? `: ${data.description}` : "";
    } catch {
      // ignore JSON parse errors, keep the status
    }
    throw new Error(`Telegram API ${res.status}${detail}`);
  }
}
