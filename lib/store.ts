import { promises as fs } from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// BlogFlow store — generic workflow engine data model.
//
// A workflow = one trigger + one or more actions. v1 ships a single
// built-in template (rss-to-telegram), but the engine is generic: new
// trigger/action types plug into the registries in lib/engine/registry.ts
// without touching the runner or this store.
//
// STORAGE (7 Des 2026): Supabase is the production store. When
// NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set, state
// lives in the `blogflow_store` table (single row, id = 1, JSONB `data`).
// Without them (local dev), it falls back to data/blogflow.json — which
// does NOT persist on Vercel serverless (read-only/ephemeral filesystem),
// so the dashboard state resets there. See README "Storage & Supabase
// upgrade path" and supabase-setup.sql.
// ---------------------------------------------------------------------------

export type TriggerType = "rss-new-item";
export type ActionType = "telegram-send-message" | "medium-publish";

export interface WorkflowTrigger {
  type: TriggerType;
  config: {
    rssUrl: string;
  };
}

export interface WorkflowAction {
  type: ActionType;
  /**
   * Config fields are per action type — only the fields of the action's
   * own type are read (see lib/engine/registry.ts):
   * - telegram-send-message: chatId (+ messageTemplate?)
   * - medium-publish: publishStatus?, tags?, titleTemplate?,
   *   summaryTemplate? (see lib/medium.ts)
   */
  config: {
    /**
     * Telegram destination, configurable per workflow (per blog in v1):
     * a channel @username, a group id (-100...), or a personal chat id.
     * The BlogFlow bot must be an admin of the channel/group, or the user
     * must have started the bot (personal chat), before posting works.
     */
    chatId?: string;
    /** Message template. Placeholders: {title} {link} {date} */
    messageTemplate?: string;
    /** Medium publish status. Default: "draft" (see lib/medium.ts). */
    publishStatus?: "draft" | "public" | "unlisted";
    /** Medium tags (max 3 used, each max 25 chars). */
    tags?: string[];
    /** Medium English title template. Placeholders: {title} {link} {date} */
    titleTemplate?: string;
    /** Medium English summary template. Placeholders: {title} {link} {date} */
    summaryTemplate?: string;
  };
}

export interface Workflow {
  id: string;
  name: string;
  enabled: boolean;
  /** Built-in template id this workflow was created from (v1: rss-to-telegram). */
  template: string;
  trigger: WorkflowTrigger;
  actions: WorkflowAction[];
  createdAt: string;
  lastRunAt: string | null;
  /** guid of the newest feed item seen so far (dedupe cursor). */
  lastSeenGuid: string | null;
}

export type RunStatus = "success" | "partial" | "failed" | "no-new-items";

export interface RunItemDetail {
  title: string;
  link: string;
  status: "shared" | "failed" | "skipped";
  error?: string;
}

export interface RunRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  startedAt: string;
  status: RunStatus;
  itemsFound: number;
  itemsShared: number;
  error?: string | null;
  details: RunItemDetail[];
}

export interface StoreData {
  version: 1;
  workflows: Workflow[];
  runs: RunRecord[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "blogflow.json");

// --- Supabase (production store) -------------------------------------------
const SUPABASE_TABLE = "blogflow_store";
const SUPABASE_ROW_ID = 1;

let supabase: SupabaseClient | null | undefined;

function getSupabase(): SupabaseClient | null {
  if (supabase !== undefined) return supabase;
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) {
    supabase = null;
    return supabase;
  }
  supabase = createClient(url, key, { auth: { persistSession: false } });
  return supabase;
}

export function isSupabaseConfigured(): boolean {
  return getSupabase() !== null;
}

async function readSupabase(): Promise<StoreData | null> {
  const client = getSupabase();
  if (!client) return null;
  const { data, error } = await client
    .from(SUPABASE_TABLE)
    .select("data")
    .eq("id", SUPABASE_ROW_ID)
    .maybeSingle();
  if (error || !data) return null;
  const parsed = (data as { data: unknown }).data as StoreData;
  if (!parsed || !Array.isArray(parsed.workflows)) return null;
  return {
    version: 1,
    workflows: parsed.workflows,
    runs: Array.isArray(parsed.runs) ? parsed.runs : [],
  };
}

async function writeSupabase(store: StoreData): Promise<boolean> {
  const client = getSupabase();
  if (!client) return false;
  const { error } = await client.from(SUPABASE_TABLE).upsert(
    {
      id: SUPABASE_ROW_ID,
      data: store,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    console.warn("[blogflow] Supabase write failed:", error.message);
    return false;
  }
  return true;
}

// --- JSON file fallback (local dev only) ------------------------------------
// In-memory cache: reads stay fast, and the app keeps working on
// read-only filesystems (e.g. Vercel serverless), where writes are skipped
// and state lives only in memory. For persistent production storage,
// Supabase is used instead — see above.
let cache: StoreData | null = null;
let diskWritable: boolean | null = null;

export function emptyStore(): StoreData {
  return { version: 1, workflows: [], runs: [] };
}

async function readJsonFile(): Promise<StoreData> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as StoreData;
    cache = {
      version: 1,
      workflows: Array.isArray(parsed.workflows) ? parsed.workflows : [],
      runs: Array.isArray(parsed.runs) ? parsed.runs : [],
    };
  } catch {
    cache = emptyStore();
  }
  return cache;
}

async function writeJsonFile(data: StoreData): Promise<boolean> {
  cache = data;
  if (diskWritable === false) return false;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
    diskWritable = true;
    return true;
  } catch {
    diskWritable = false;
    console.warn(
      "[blogflow] data file is not writable (read-only filesystem?). State is kept in memory only. Connect Supabase for persistent storage — see README."
    );
    return false;
  }
}

export async function readStore(): Promise<StoreData> {
  if (getSupabase()) {
    return (await readSupabase()) ?? emptyStore();
  }
  return readJsonFile();
}

export async function writeStore(data: StoreData): Promise<boolean> {
  if (getSupabase()) {
    return writeSupabase(data);
  }
  return writeJsonFile(data);
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
