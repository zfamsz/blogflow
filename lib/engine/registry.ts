import type { WorkflowTrigger, WorkflowAction } from "@/lib/store";
import { fetchFeedItems, type FeedItem } from "@/lib/rss";
import { sendTelegramMessage } from "@/lib/telegram";

// ---------------------------------------------------------------------------
// Extension points for the generic workflow engine.
//
// To add a new trigger: implement a TriggerHandler and register it in
// TRIGGERS below. To add a new action: implement an ActionHandler and
// register it in ACTIONS. The runner (runner.ts), the store, and the API
// routes never need to change.
// ---------------------------------------------------------------------------

export interface TriggerContext {
  lastSeenGuid: string | null;
}

export interface TriggerResult {
  /** New items, newest first. */
  items: FeedItem[];
  /** Cursor to store as lastSeenGuid after this run. */
  newCursor: string | null;
}

export type TriggerHandler = (
  trigger: WorkflowTrigger,
  ctx: TriggerContext
) => Promise<TriggerResult>;

export interface ActionContext {
  workflowName: string;
}

export type ActionHandler = (
  action: WorkflowAction,
  item: FeedItem,
  ctx: ActionContext
) => Promise<void>;

/** RSS trigger: returns feed items newer than the stored cursor. */
const rssNewItemTrigger: TriggerHandler = async (trigger, ctx) => {
  const items = await fetchFeedItems(trigger.config.rssUrl);
  if (items.length === 0) {
    return { items: [], newCursor: ctx.lastSeenGuid };
  }
  const newestGuid = items[0].guid;
  // First run (no cursor yet): baseline only — mark the newest item as
  // seen and share nothing, so old posts are not blasted to the channel.
  if (!ctx.lastSeenGuid) {
    return { items: [], newCursor: newestGuid };
  }
  const fresh: FeedItem[] = [];
  for (const item of items) {
    if (item.guid === ctx.lastSeenGuid) break;
    fresh.push(item);
  }
  return { items: fresh, newCursor: newestGuid };
};

export const TRIGGERS: Record<
  string,
  { label: string; description: string; handler: TriggerHandler }
> = {
  "rss-new-item": {
    label: "Artikel baru di RSS",
    description: "Memicu saat ada artikel baru di feed RSS blog.",
    handler: rssNewItemTrigger,
  },
};

/** Telegram action: send one feed item to a channel/group/chat. */
const telegramSendMessage: ActionHandler = async (action, item) => {
  const template = action.config.messageTemplate || "{title}\n{link}";
  const date = item.publishedAt
    ? new Date(item.publishedAt).toLocaleString("id-ID")
    : "";
  const text = template
    .split("{title}")
    .join(item.title)
    .split("{link}")
    .join(item.link)
    .split("{date}")
    .join(date);
  await sendTelegramMessage(action.config.chatId, text);
};

export const ACTIONS: Record<
  string,
  { label: string; description: string; handler: ActionHandler }
> = {
  "telegram-send-message": {
    label: "Kirim ke Telegram",
    description:
      "Kirim judul + link ke channel, grup, atau chat Telegram.",
    handler: telegramSendMessage,
  },
  // Pro actions (Facebook/Medium/LinkedIn, AI caption, ...) are NOT
  // registered here yet — they have no handler in v1. They are listed
  // as locked features in lib/pro.ts and in the dashboard UI.
};
