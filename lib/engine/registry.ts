import type { WorkflowTrigger, WorkflowAction } from "@/lib/store";
import { fetchFeedItems, type FeedItem } from "@/lib/rss";
import { sendTelegramMessage } from "@/lib/telegram";
import {
  publishMediumPostForItem,
  type MediumPublishStatus,
} from "@/lib/medium";
import { getPlan, multiPlatformAllowed } from "@/lib/pro";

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
  const chatId = action.config.chatId;
  if (!chatId) {
    throw new Error("Tujuan Telegram belum diatur untuk workflow ini.");
  }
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
  await sendTelegramMessage(chatId, text);
};

/**
 * Medium action: publish one feed item to the author's Medium profile.
 * Pro-gated (multi-platform) — see lib/pro.ts. The post is built in
 * English (blog is Indonesian, Medium must be English) by
 * lib/medium.ts: an English summary + link to the original article,
 * canonicalUrl set to the original. Default status is "draft" so the
 * post lands for review before going public.
 */
const mediumPublish: ActionHandler = async (action, item) => {
  if (!multiPlatformAllowed(getPlan())) {
    throw new Error(
      "Medium publish adalah fitur Pro (multi-platform). Set BLOGFLOW_PLAN=pro di env untuk mengaktifkannya."
    );
  }
  const publishStatus = action.config.publishStatus;
  const config: {
    publishStatus?: MediumPublishStatus;
    tags?: string[];
    titleTemplate?: string;
    summaryTemplate?: string;
  } = {
    ...(publishStatus ? { publishStatus } : {}),
    ...(action.config.tags ? { tags: action.config.tags } : {}),
    ...(action.config.titleTemplate
      ? { titleTemplate: action.config.titleTemplate }
      : {}),
    ...(action.config.summaryTemplate
      ? { summaryTemplate: action.config.summaryTemplate }
      : {}),
  };
  const result = await publishMediumPostForItem(item, config);
  // The runner records the item as "shared"; the Medium URL is logged
  // for the run history via console (no extra store field in v1).
  console.log(
    `[blogflow] medium published: ${item.title} -> ${result.url || result.id} (${result.publishStatus})`
  );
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
  "medium-publish": {
    label: "Terbitkan ke Medium (Pro)",
    description:
      "Terbitkan ringkasan Inggris artikel ke profil Medium (draft default), dengan canonical link ke artikel asli.",
    handler: mediumPublish,
  },
  // Pro actions (Facebook/LinkedIn, AI caption, ...) are NOT registered
  // here yet — they have no handler in v1. They are listed as locked
  // features in lib/pro.ts and in the dashboard UI.
};
