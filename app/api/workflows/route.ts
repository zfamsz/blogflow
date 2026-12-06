import { NextResponse } from "next/server";
import {
  readStore,
  writeStore,
  newId,
  type Workflow,
} from "@/lib/store";
import { getPlan, maxWorkflows } from "@/lib/pro";

export async function GET() {
  const store = await readStore();
  return NextResponse.json({ workflows: store.workflows });
}

interface CreateBody {
  name?: unknown;
  rssUrl?: unknown;
  chatId?: unknown;
  messageTemplate?: unknown;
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
 * Create a workflow from the built-in "rss-to-telegram" template.
 * Body: { name, rssUrl, chatId, messageTemplate? }
 * chatId is the Telegram destination for this blog: a channel @username,
 * a group id (-100...), or a personal chat id. If omitted, the
 * TELEGRAM_CHAT_ID env default is used when set.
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
    ],
    createdAt: new Date().toISOString(),
    lastRunAt: null,
    lastSeenGuid: null,
  };
  store.workflows.push(workflow);
  await writeStore(store);
  return NextResponse.json({ workflow }, { status: 201 });
}

/** Toggle a workflow on/off. Body: { id, enabled } */
export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    id?: unknown;
    enabled?: unknown;
  } | null;
  if (!body || typeof body.id !== "string" || typeof body.enabled !== "boolean") {
    return NextResponse.json(
      { error: "Body harus berisi { id, enabled }." },
      { status: 400 }
    );
  }
  const store = await readStore();
  const workflow = store.workflows.find((w) => w.id === body.id);
  if (!workflow) {
    return NextResponse.json(
      { error: "Workflow tidak ditemukan." },
      { status: 404 }
    );
  }
  workflow.enabled = body.enabled;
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
