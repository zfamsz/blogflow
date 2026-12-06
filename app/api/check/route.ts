import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { runWorkflow, runAllWorkflows } from "@/lib/engine/runner";

/**
 * Manual run. POST with no body runs every enabled workflow.
 * POST { workflowId } runs just that one workflow.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    workflowId?: unknown;
  } | null;
  const workflowId =
    body && typeof body.workflowId === "string" ? body.workflowId : null;

  if (workflowId) {
    const store = await readStore();
    const workflow = store.workflows.find((w) => w.id === workflowId);
    if (!workflow) {
      return NextResponse.json(
        { error: "Workflow tidak ditemukan." },
        { status: 404 }
      );
    }
    if (!workflow.enabled) {
      return NextResponse.json(
        { error: "Workflow ini sedang nonaktif." },
        { status: 400 }
      );
    }
    const result = await runWorkflow(workflow);
    return NextResponse.json({ results: [result] });
  }

  const results = await runAllWorkflows();
  return NextResponse.json({ results });
}
