import { promises as fs } from "fs";
import path from "path";

// ---------------------------------------------------------------------------
// BlogFlow store — generic workflow engine data model.
//
// A workflow = one trigger + one or more actions. v1 ships a single
// built-in template (rss-to-telegram), but the engine is generic: new
// trigger/action types plug into the registries in lib/engine/registry.ts
// without touching the runner or this store.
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

// In-memory cache: reads stay fast, and the app keeps working on
// read-only filesystems (e.g. Vercel serverless), where writes are skipped
// and state lives only in memory. For persistent production storage,
// connect Supabase — see README ("Supabase upgrade path").
let cache: StoreData | null = null;
let diskWritable: boolean | null = null;

export function emptyStore(): StoreData {
  return { version: 1, workflows: [], runs: [] };
}

export async function readStore(): Promise<StoreData> {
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

export async function writeStore(data: StoreData): Promise<boolean> {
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

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
