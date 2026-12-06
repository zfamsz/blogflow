import {
  readStore,
  writeStore,
  newId,
  type RunRecord,
  type Workflow,
} from "@/lib/store";
import { TRIGGERS, ACTIONS } from "./registry";

export interface RunSummary {
  workflowId: string;
  workflowName: string;
  status: RunRecord["status"];
  itemsFound: number;
  itemsShared: number;
  error?: string | null;
}

/** Run one workflow: fire its trigger, then run each action per new item. */
export async function runWorkflow(workflow: Workflow): Promise<RunSummary> {
  const startedAt = new Date().toISOString();
  const run: RunRecord = {
    id: newId("run"),
    workflowId: workflow.id,
    workflowName: workflow.name,
    startedAt,
    status: "no-new-items",
    itemsFound: 0,
    itemsShared: 0,
    error: null,
    details: [],
  };
  const store = await readStore();
  try {
    const triggerDef = TRIGGERS[workflow.trigger.type];
    if (!triggerDef) {
      throw new Error(`Trigger belum didukung: ${workflow.trigger.type}`);
    }
    const { items, newCursor } = await triggerDef.handler(workflow.trigger, {
      lastSeenGuid: workflow.lastSeenGuid,
    });
    run.itemsFound = items.length;
    if (items.length === 0) {
      run.status = "no-new-items";
    } else {
      // Share oldest-first so the channel reads in chronological order.
      let shared = 0;
      let failed = 0;
      for (const item of [...items].reverse()) {
        let error: string | undefined;
        for (const action of workflow.actions) {
          const actionDef = ACTIONS[action.type];
          if (!actionDef) {
            error = `Action belum didukung: ${action.type}`;
            break;
          }
          try {
            await actionDef.handler(action, item, {
              workflowName: workflow.name,
            });
          } catch (err) {
            error = err instanceof Error ? err.message : String(err);
            break;
          }
        }
        if (error) {
          failed++;
          run.details.push({
            title: item.title,
            link: item.link,
            status: "failed",
            error,
          });
        } else {
          shared++;
          run.details.push({
            title: item.title,
            link: item.link,
            status: "shared",
          });
        }
      }
      run.itemsShared = shared;
      run.status = failed === 0 ? "success" : shared > 0 ? "partial" : "failed";
    }
    // Advance the cursor even on partial failure, so one bad item does
    // not block the whole feed forever. Failures stay visible in history.
    workflow.lastSeenGuid = newCursor;
  } catch (err) {
    run.status = "failed";
    run.error = err instanceof Error ? err.message : String(err);
  }
  workflow.lastRunAt = startedAt;

  const idx = store.workflows.findIndex((w) => w.id === workflow.id);
  if (idx >= 0) store.workflows[idx] = workflow;
  store.runs.unshift(run);
  store.runs = store.runs.slice(0, 100);
  await writeStore(store);

  return {
    workflowId: workflow.id,
    workflowName: workflow.name,
    status: run.status,
    itemsFound: run.itemsFound,
    itemsShared: run.itemsShared,
    error: run.error,
  };
}

/** Run every enabled workflow, in creation order. */
export async function runAllWorkflows(): Promise<RunSummary[]> {
  const store = await readStore();
  const enabled = store.workflows.filter((w) => w.enabled);
  const results: RunSummary[] = [];
  for (const workflow of enabled) {
    results.push(await runWorkflow(workflow));
  }
  return results;
}
