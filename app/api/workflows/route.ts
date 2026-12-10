import { NextResponse } from "next/server";
import {
  readStore,
  writeStore,
  newId,
  type Workflow,
} from "@/lib/store";
import { getPlan, maxWorkflows, multiPlatformAllowed } from "@/lib/pro";
import { MEDIUM_PUBLISH_STATUSES } from "@/lib/medium";

export async function GET() {
  const store = await readStore();
  return NextResponse.json({ workflows: store.workflows });
}

interface CreateBody {
  name?: unknown;
  rssUrl?: unknown;
  chatId?: unknown;
  messageTemplate?: unknown;
  publishToMedium?: unknown;
  mediumPublishStatus?: unknown;
  mediumTags?: unknown;
  mediumTitleTemplate?: unknown;
  mediumSummaryTemplate?: unknown;
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Create a workflow from the built-in "rss-to-telegram" template, with an
 * optional Medium publish action.
 * Body: { name, rssUrl, chatId, messageTemplate?,
 *         publishToMedium?, mediumPublishStatus?, mediumTags?,
 *         mediumTitleTemplate?, mediumSummaryTemplate? }
 * chatId is the Telegram destination for this blog: a channel @username,
 * a group id (-100...), or a personal chat id. If omitted, the
 * TELEGRAM_CHAT_ID env default is used when set.
 *
 * Medium publish is a Pro (multi-platform) action: on the free plan the
 * request is rejected with 403 + { pro: true }. The Medium post is built
 * in English (see lib/medium.ts) and defaults to "draft" status.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as CreateBody | null;
  if (!body) {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name === "") {
    return NextResponse.json({ error: "Nama blog wajib diisi." }, { status: 400 });
  }
  if (!isHttpUrl(body.rssUrl)) {
    return NextResponse.json(
      { error: "URL RSS tidak valid. Pakai alamat http(s) feed RSS/Atom blog." },
      { status: 400 }
    );
  }
  let chatId =
    typeof body.chatId === "string" ? body.chatId.trim() : "";
  if (chatId === "") {
    chatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
  }
  if (chatId === "") {
    return NextResponse.json(
      {
        error:
          "Tujuan Telegram wajib diisi (mis. @username channel, ID grup, atau ID chat).",
      },
      { status: 400 }
    );
  }
  const messageTemplate =
    typeof body.messageTemplate === "string" &&
    body.messageTemplate.trim() !== ""
      ? body.messageTemplate
      : undefined;

  // Optional Medium publish action (Pro / multi-platform).
  const publishToMedium = body.publishToMedium === true;
  const store = await readStore();
  const plan = getPlan();
  const max = maxWorkflows(plan);
  if (max !== null && store.workflows.length >= max) {
    return NextResponse.json(
      {
        error:
          "Paket gratis dibatasi 1 blog. Upgrade ke Pro untuk multi-blog tanpa batas.",
        pro: true,
      },
      { status: 403 }
    );
  }
  if (publishToMedium && !multiPlatformAllowed(plan)) {
    return NextResponse.json(
      {
        error:
          "Medium publish adalah fitur Pro (multi-platform). Set BLOGFLOW_PLAN=pro di env untuk mengaktifkannya.",
        pro: true,
      },
      { status: 403 }
    );
  }
  const mediumPublishStatus =
    typeof body.mediumPublishStatus === "string" &&
    (MEDIUM_PUBLISH_STATUSES as string[]).includes(body.mediumPublishStatus)
      ? (body.mediumPublishStatus as (typeof MEDIUM_PUBLISH_STATUSES)[number])
      : "draft";
  const mediumTags =
    typeof body.mediumTags === "string"
      ? body.mediumTags
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t !== "")
          .slice(0, 5)
      : [];
  const mediumTitleTemplate =
    typeof body.mediumTitleTemplate === "string" &&
    body.mediumTitleTemplate.trim() !== ""
      ? body.mediumTitleTemplate
      : undefined;
  const mediumSummaryTemplate =
    typeof body.mediumSummaryTemplate === "string" &&
    body.mediumSummaryTemplate.trim() !== ""
      ? body.mediumSummaryTemplate
      : undefined;

  const workflow: Workflow = {
    id: newId("wf"),
    name,
    enabled: true,
    template: "rss-to-telegram",
    trigger: { type: "rss-new-item", config: { rssUrl: body.rssUrl } },
    actions: [
      {
        type: "telegram-send-message",
        config: { chatId, messageTemplate },
      },
      ...(publishToMedium
        ? [
            {
              type: "medium-publish" as const,
              config: {
                publishStatus: mediumPublishStatus,
                ...(mediumTags.length > 0 ? { tags: mediumTags } : {}),
                ...(mediumTitleTemplate
                  ? { titleTemplate: mediumTitleTemplate }
                  : {}),
                ...(mediumSummaryTemplate
                  ? { summaryTemplate: mediumSummaryTemplate }
                  : {}),
              },
            },
          ]
        : []),
    ],
    createdAt: new Date().toISOString(),
    lastRunAt: null,
    lastSeenGuid: null,
  };
  store.workflows.push(workflow);
  await writeStore(store);
  return NextResponse.json({ workflow }, { status: 201 });
}

/**
 * Update a workflow. Body: { id, enabled?, chatId?, lastSeenGuid? }
 * - enabled: toggle on/off.
 * - chatId: Telegram destination for the telegram-send-message action
 *   (channel @username, group id -100..., or personal chat id).
 * - lastSeenGuid: RSS dedupe cursor; set to an older item's guid/link to
 *   re-share newer items, or null to re-baseline on the next run.
 * At least one of enabled/chatId/lastSeenGuid must be present.
 */
export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    id?: unknown;
    enabled?: unknown;
    chatId?: unknown;
    lastSeenGuid?: unknown;
  } | null;
  if (!body || typeof body.id !== "string") {
    return NextResponse.json(
      { error: "Body harus berisi { id, enabled?, chatId?, lastSeenGuid? }." },
      { status: 400 }
    );
  }
  const hasEnabled = typeof body.enabled === "boolean";
  const hasChatId =
    typeof body.chatId === "string" && body.chatId.trim() !== "";
  const hasCursor =
    body.lastSeenGuid === null ||
    (typeof body.lastSeenGuid === "string" &&
      body.lastSeenGuid.trim() !== "");
  if (!hasEnabled && !hasChatId && !hasCursor) {
    return NextResponse.json(
      {
        error:
          "Tidak ada yang diubah: isi salah satu dari enabled, chatId, atau lastSeenGuid.",
      },
      { status: 400 }
    );
  }
  const store = await readStore();
  const workflow = store.workflows.find((w) => w.id === body.id);
  if (!workflow) {
    return NextResponse.json(
      { error: "Workflow tidak ditemukan." },
      { status: 400 }
    );
  }
  if (hasEnabled) {
    workflow.enabled = body.enabled as boolean;
  }
  if (hasChatId) {
    const action = workflow.actions.find(
      (a) => a.type === "telegram-send-message"
    );
    if (!action) {
      return NextResponse.json(
        { error: "Workflow ini tidak punya action telegram-send-message." },
        { status: 400 }
      );
    }
    action.config.chatId = (body.chatId as string).trim();
  }
  if (hasCursor) {
    workflow.lastSeenGuid =
      body.lastSeenGuid === null
        ? null
        : (body.lastSeenGuid as string).trim();
  }
  await writeStore(store);
  return NextResponse.json({ workflow });
}

/** Delete a workflow (and keep its run history). Query: ?id=wf_... */
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json(
      { error: "Parameter id wajib diisi." },
      { status: 400 }
    );
  }
  const store = await readStore();
  const before = store.workflows.length;
  store.workflows = store.workflows.filter((w) => w.id !== id);
  if (store.workflows.length === before) {
    return NextResponse.json(
      { error: "Workflow tidak ditemukan." },
      { status: 404 }
    );
  }
  await writeStore(store);
  return NextResponse.json({ ok: true });
}
