// Pro (paid) features — locked in v1.
//
// Listed here so the UI and the free-plan limits share one source of
// truth. No Pro feature is implemented yet; each item documents what
// building it needs. See README ("Free vs Pro").

export interface ProFeature {
  id: string;
  label: string;
  description: string;
}

export const PRO_FEATURES: ProFeature[] = [
  {
    id: "multi-blog",
    label: "Multi-blog tanpa batas",
    description:
      "Hubungkan blog sebanyak-banyaknya. Paket gratis: 1 blog (1 workflow).",
  },
  {
    id: "multi-platform",
    label: "Multi-platform",
    description:
      "Auto-share ke Facebook, Medium, dan LinkedIn, bukan cuma Telegram.",
  },
  {
    id: "ai-caption",
    label: "AI caption + hashtag",
    description:
      "Caption dan hashtag otomatis dibuat AI untuk tiap postingan.",
  },
  {
    id: "bulk-schedule",
    label: "Bulk scheduling",
    description:
      "Jadwalkan banyak postingan sekaligus dan atur antrean posting.",
  },
  {
    id: "analytics",
    label: "Analitik",
    description:
      "Statistik klik dan engagement per postingan dan per channel.",
  },
];

/** Free plan allows 1 workflow (1 blog). Pro allows unlimited. */
export const FREE_PLAN_MAX_WORKFLOWS = 1;

export function getPlan(): "free" | "pro" {
  return process.env.BLOGFLOW_PLAN === "pro" ? "pro" : "free";
}

/** Max workflows for a plan, or null for unlimited. */
export function maxWorkflows(plan: "free" | "pro"): number | null {
  return plan === "pro" ? null : FREE_PLAN_MAX_WORKFLOWS;
}
