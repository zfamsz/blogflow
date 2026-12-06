import type { FeedItem } from "@/lib/rss";

const MEDIUM_API = "https://api.medium.com/v1";

// ---------------------------------------------------------------------------
// Medium publish action (Pro / multi-platform).
//
// Publishes a blog post to the author's Medium profile via the Medium API:
//   GET  /v1/me                       -> resolves the author userId
//   POST /v1/users/{userId}/posts     -> creates the post
//
// ⚠️  IMPORTANT — Medium closed its API to new integrations:
// Medium's own docs warn "The Medium API is no longer supported", and
// since 2025-01-01 Medium issues NO new integration tokens — only tokens
// minted before that date still work. So MEDIUM_TOKEN only works if the
// author already holds a pre-2025 self-issued integration token
// (Medium → Settings → Security → Integration tokens). If no such token
// exists, this action will fail with a 401 and the fallback is Medium's
// web import tool (paste the blog URL — canonical link is set
// automatically). Do NOT promise API automation to new users.
//
// Auth is a self-issued integration token (Bearer). No OAuth flow is
// implemented — BlogFlow is not a registered Medium integration and
// Medium accepts no new ones.
// ---------------------------------------------------------------------------

export type MediumPublishStatus = "draft" | "public" | "unlisted";

export const MEDIUM_PUBLISH_STATUSES: MediumPublishStatus[] = [
  "draft",
  "public",
  "unlisted",
];

export function getMediumToken(): string | null {
  const token = process.env.MEDIUM_TOKEN;
  return token && token.trim() !== "" ? token.trim() : null;
}

export function isMediumConfigured(): boolean {
  return getMediumToken() !== null;
}

interface MediumApiError {
  errors?: { message?: string; code?: number }[];
}

async function mediumErrorMessage(res: Response): Promise<string> {
  let detail = "";
  try {
    const data = (await res.json()) as MediumApiError;
    const first = data.errors?.[0];
    if (first?.message) detail = `: ${first.message}`;
    else if (first?.code !== undefined) detail = ` (code ${first.code})`;
  } catch {
    // ignore JSON parse errors, keep the status
  }
  return `Medium API ${res.status}${detail}`;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    "Accept-Charset": "utf-8",
  };
}

// userId is cached per token for the lifetime of the server instance,
// so each publish does not re-fetch /v1/me.
let cachedToken: string | null = null;
let cachedUserId: string | null = null;

/** Resolve the authenticated Medium user's id (GET /v1/me). */
export async function getMediumUserId(token: string): Promise<string> {
  if (cachedUserId && cachedToken === token) return cachedUserId;
  const res = await fetch(`${MEDIUM_API}/me`, {
    method: "GET",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await mediumErrorMessage(res));
  }
  const data = (await res.json()) as { data?: { id?: string } };
  const id = data.data?.id;
  if (!id) {
    throw new Error("Medium API /v1/me tidak mengembalikan id pengguna.");
  }
  cachedToken = token;
  cachedUserId = id;
  return id;
}

export interface MediumPostInput {
  title: string;
  /** Full post body as an HTML fragment. */
  content: string;
  /** Tags — Medium only uses the first 3, each max 25 chars. */
  tags?: string[];
  /** Original home of the content (the blog article URL). */
  canonicalUrl?: string;
  publishStatus?: MediumPublishStatus;
}

export interface MediumPostResult {
  id: string;
  url: string;
  publishStatus: string;
}

/**
 * Create a post on the authenticated user's Medium profile.
 * Returns the created post's id, URL and publish status.
 */
export async function publishMediumPost(
  input: MediumPostInput
): Promise<MediumPostResult> {
  const token = getMediumToken();
  if (!token) {
    throw new Error(
      "MEDIUM_TOKEN belum diatur. Isi env MEDIUM_TOKEN dengan integration token Medium (lihat README). " +
        "Catatan: Medium sudah tidak menerbitkan token integrasi baru sejak 2025 — hanya token lama (sebelum 2025) yang masih berfungsi."
    );
  }
  // Medium ignores titles longer than 100 characters.
  const title = input.title.trim().slice(0, 100);
  if (title === "") {
    throw new Error("Judul Medium kosong.");
  }
  if (!input.content || input.content.trim() === "") {
    throw new Error("Konten Medium kosong.");
  }
  const tags = (input.tags ?? [])
    .map((t) => t.trim())
    .filter((t) => t !== "" && t.length <= 25)
    .slice(0, 3);
  const publishStatus: MediumPublishStatus =
    input.publishStatus && MEDIUM_PUBLISH_STATUSES.includes(input.publishStatus)
      ? input.publishStatus
      : "draft";

  const userId = await getMediumUserId(token);
  const res = await fetch(`${MEDIUM_API}/users/${userId}/posts`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({
      title,
      contentFormat: "html",
      content: input.content,
      ...(tags.length > 0 ? { tags } : {}),
      ...(input.canonicalUrl ? { canonicalUrl: input.canonicalUrl } : {}),
      publishStatus,
    }),
  });
  if (!res.ok) {
    throw new Error(await mediumErrorMessage(res));
  }
  const data = (await res.json()) as {
    data?: { id?: string; url?: string; publishStatus?: string };
  };
  if (!data.data?.id) {
    throw new Error("Medium API tidak mengembalikan id post.");
  }
  return {
    id: data.data.id,
    url: data.data.url ?? "",
    publishStatus: data.data.publishStatus ?? publishStatus,
  };
}

// ---------------------------------------------------------------------------
// English content builder — LANGUAGE RULE (owner, 6 Des 2026):
// the blog is Bahasa Indonesia, Medium posts MUST be English.
//
// The RSS source only carries the Indonesian article, and no translation
// service is wired into BlogFlow yet, so v1 does NOT pretend to translate
// the full article. Instead it publishes an English summary post whose
// canonicalUrl points back to the original Indonesian article (so the
// blog keeps the SEO credit and readers land on the full version).
//
// Translation hook (TODO): when a translation provider is wired in,
// translate the title + full article body to English inside
// buildMediumContent (or a `translateToEnglish` helper called from it)
// and pass the translated HTML as `content`. The `titleTemplate` /
// `summaryTemplate` config fields below are the per-workflow hook points
// for that — a workflow can already override the English title/summary
// text without code changes.
// ---------------------------------------------------------------------------

export interface MediumContentOptions {
  /** English title template. Placeholders: {title} {link} {date} */
  titleTemplate?: string;
  /** English summary template. Placeholders: {title} {link} {date} */
  summaryTemplate?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function applyTemplate(
  template: string,
  item: FeedItem,
  date: string
): string {
  return template
    .split("{title}")
    .join(item.title)
    .split("{link}")
    .join(item.link)
    .split("{date}")
    .join(date);
}

export interface BuiltMediumContent {
  /** Title to send to Medium (original blog title, or titleTemplate). */
  title: string;
  /** English HTML body. */
  content: string;
  /** Always the original article URL (canonical home of the content). */
  canonicalUrl: string;
}

/**
 * Build the English Medium post for one RSS item.
 *
 * NOTE: the title is the original blog title unless `titleTemplate` is
 * set — a real English title needs the translation step (see TODO above).
 * The body is always English: a note that the full article is in
 * Indonesian, a short English summary, and a link to the original.
 * Default publishStatus for this action is "draft", so the post lands as
 * a draft on Medium for review (and a chance to fix the title into
 * English) before it goes public.
 */
export function buildMediumContent(
  item: FeedItem,
  opts: MediumContentOptions = {}
): BuiltMediumContent {
  const date = item.publishedAt
    ? new Date(item.publishedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "";
  const title = opts.titleTemplate
    ? applyTemplate(opts.titleTemplate, item, date)
    : item.title;
  const summary = opts.summaryTemplate
    ? applyTemplate(opts.summaryTemplate, item, date)
    : "A new article from the Crypton blog. Read the full version in Indonesian at the link below.";
  const safeTitle = escapeHtml(item.title);
  const safeLink = escapeHtml(item.link);
  const content =
    `<h1>${escapeHtml(title)}</h1>` +
    `<p><em>This post was originally published in Indonesian on the Crypton blog. ` +
    `Below is a short English summary — read the full article at the link.</em></p>` +
    `<p>${escapeHtml(summary)}</p>` +
    `<p>Read the full article (in Indonesian): ` +
    `<a href="${safeLink}">${safeTitle}</a></p>`;
  return { title, content, canonicalUrl: item.link };
}

export interface MediumActionConfig {
  publishStatus?: MediumPublishStatus;
  tags?: string[];
  titleTemplate?: string;
  summaryTemplate?: string;
}

/** Publish one RSS item to Medium using the workflow action config. */
export async function publishMediumPostForItem(
  item: FeedItem,
  config: MediumActionConfig
): Promise<MediumPostResult> {
  const built = buildMediumContent(item, {
    titleTemplate: config.titleTemplate,
    summaryTemplate: config.summaryTemplate,
  });
  return publishMediumPost({
    title: built.title,
    content: built.content,
    tags: config.tags,
    canonicalUrl: built.canonicalUrl,
    publishStatus: config.publishStatus ?? "draft",
  });
}
