"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PRO_FEATURES } from "@/lib/pro";

interface WorkflowDto {
  id: string;
  name: string;
  enabled: boolean;
  template: string;
  trigger: { type: string; config: { rssUrl: string } };
  actions: {
    type: string;
    config: {
      chatId?: string;
      messageTemplate?: string;
      publishStatus?: string;
      tags?: string[];
      titleTemplate?: string;
      summaryTemplate?: string;
    };
  }[];
  createdAt: string;
  lastRunAt: string | null;
  lastSeenGuid: string | null;
}

interface RunDto {
  id: string;
  workflowId: string;
  workflowName: string;
  startedAt: string;
  status: string;
  itemsFound: number;
  itemsShared: number;
  error?: string | null;
  details: { title: string; link: string; status: string; error?: string }[];
}

interface SettingsDto {
  plan: string;
  maxWorkflows: number | null;
  telegramConfigured: boolean;
  defaultChatConfigured: boolean;
  mediumConfigured: boolean;
}

interface CheckResult {
  workflowId: string;
  workflowName: string;
  status: string;
  itemsFound: number;
  itemsShared: number;
  error?: string | null;
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("id-ID");
  } catch {
    return iso;
  }
}

// Shared loader: fetches dashboard data, sets no state itself.
async function fetchAll() {
  const [sRes, wRes, rRes] = await Promise.all([
    fetch("/api/settings"),
    fetch("/api/workflows"),
    fetch("/api/runs?limit=20"),
  ]);
  return {
    settings: sRes.ok ? ((await sRes.json()) as SettingsDto) : null,
    workflows: wRes.ok
      ? (((await wRes.json()).workflows ?? []) as WorkflowDto[])
      : null,
    runs: rRes.ok ? (((await rRes.json()).runs ?? []) as RunDto[]) : null,
  };
}

const STATUS_LABEL: Record<string, string> = {
  success: "Berhasil",
  partial: "Sebagian berhasil",
  failed: "Gagal",
  "no-new-items": "Tidak ada artikel baru",
};

export default function DashboardPage() {
  const [settings, setSettings] = useState<SettingsDto | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowDto[]>([]);
  const [runs, setRuns] = useState<RunDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [rssUrl, setRssUrl] = useState("");
  const [chatId, setChatId] = useState("");
  const [messageTemplate, setMessageTemplate] = useState("");
  const [publishToMedium, setPublishToMedium] = useState(false);
  const [mediumPublishStatus, setMediumPublishStatus] = useState("draft");
  const [mediumTags, setMediumTags] = useState("");

  const refresh = useCallback(async () => {
    try {
      const data = await fetchAll();
      if (data.settings) setSettings(data.settings);
      if (data.workflows) setWorkflows(data.workflows);
      if (data.runs) setRuns(data.runs);
    } catch {
      setError("Gagal memuat data. Periksa koneksi lalu muat ulang.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Load once on mount. State updates happen after the fetch resolves
  // (in promise callbacks), not synchronously in the effect body.
  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((data) => {
        if (cancelled) return;
        if (data.settings) setSettings(data.settings);
        if (data.workflows) setWorkflows(data.workflows);
        if (data.runs) setRuns(data.runs);
      })
      .catch(() => {
        if (!cancelled)
          setError("Gagal memuat data. Periksa koneksi lalu muat ulang.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          rssUrl,
          chatId: chatId.trim() === "" ? undefined : chatId,
          messageTemplate: messageTemplate.trim() === "" ? undefined : messageTemplate,
          publishToMedium,
          mediumPublishStatus,
          mediumTags: mediumTags.trim() === "" ? undefined : mediumTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menambah blog.");
        return;
      }
      setName("");
      setRssUrl("");
      setChatId("");
      setMessageTemplate("");
      setPublishToMedium(false);
      setMediumPublishStatus("draft");
      setMediumTags("");
      setNotice(
        "Blog ditambahkan. Pengecekan pertama hanya menandai artikel terbaru sebagai acuan — artikel lama tidak ikut terkirim."
      );
      await refresh();
    } catch {
      setError("Gagal menambah blog. Periksa koneksi lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCheck(workflowId?: string) {
    setError(null);
    setNotice(null);
    setChecking(true);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(workflowId ? { workflowId } : {}),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Pengecekan gagal.");
        return;
      }
      const results = (data.results ?? []) as CheckResult[];
      if (results.length === 0) {
        setNotice("Tidak ada workflow aktif untuk dicek.");
      } else {
        setNotice(
          results
            .map(
              (r) =>
                `${r.workflowName}: ${STATUS_LABEL[r.status] ?? r.status} (${r.itemsShared}/${r.itemsFound} terkirim)` +
                (r.error ? ` — ${r.error}` : "")
            )
            .join("\n")
        );
      }
      await refresh();
    } catch {
      setError("Pengecekan gagal. Periksa koneksi lalu coba lagi.");
    } finally {
      setChecking(false);
    }
  }

  async function handleToggle(w: WorkflowDto) {
    setError(null);
    try {
      const res = await fetch("/api/workflows", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: w.id, enabled: !w.enabled }),
      });
      if (!res.ok) setError("Gagal mengubah status blog.");
      await refresh();
    } catch {
      setError("Gagal mengubah status blog.");
    }
  }

  async function handleDelete(w: WorkflowDto) {
    if (!window.confirm(`Hapus blog “${w.name}” dari BlogFlow?`)) return;
    setError(null);
    try {
      const res = await fetch(`/api/workflows?id=${encodeURIComponent(w.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) setError("Gagal menghapus blog.");
      await refresh();
    } catch {
      setError("Gagal menghapus blog.");
    }
  }

  const atLimit =
    settings !== null &&
    settings.maxWorkflows !== null &&
    workflows.length >= settings.maxWorkflows;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <header className="flex items-center justify-between gap-3">
        <div>
          <Link href="/" className="text-sm font-semibold uppercase tracking-widest text-emerald-600">
            BlogFlow
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Dashboard</h1>
        </div>
        <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold dark:bg-zinc-800">
          Paket: {settings ? settings.plan : "…"}
        </span>
      </header>

      {settings && !settings.telegramConfigured && (
        <div className="mt-4 rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm leading-relaxed dark:bg-amber-950">
          <span className="font-bold">Token bot Telegram belum diatur.</span>{" "}
          Auto-share belum bisa jalan. Buat bot lewat @BotFather di Telegram,
          lalu isi <code>TELEGRAM_BOT_TOKEN</code> di env (lihat README).
          Jangan lupa: tambahkan bot sebagai admin di channel/grup tujuan,
          atau start bot dulu kalau tujuannya chat pribadi.
        </div>
      )}

      {settings &&
        workflows.some((w) =>
          w.actions.some((a) => a.type === "medium-publish")
        ) &&
        !settings.mediumConfigured && (
          <div className="mt-4 rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm leading-relaxed dark:bg-amber-950">
            <span className="font-bold">Token Medium belum diatur.</span>{" "}
            Ada workflow dengan aksi Medium, tapi <code>MEDIUM_TOKEN</code>{" "}
            belum diisi di env (lihat README). Catatan: Medium sudah tidak
            menerbitkan token integrasi baru sejak 2025 — hanya token lama
            (sebelum 2025) yang masih berfungsi.
          </div>
        )}

      {error && (
        <div className="mt-4 rounded-lg border border-red-400 bg-red-50 p-4 text-sm dark:bg-red-950">
          {error}
        </div>
      )}
      {notice && (
        <div className="mt-4 whitespace-pre-line rounded-lg border border-emerald-400 bg-emerald-50 p-4 text-sm dark:bg-emerald-950">
          {notice}
        </div>
      )}

      <section className="mt-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
        <h2 className="font-bold">Tambah blog</h2>
        {atLimit ? (
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            Paket gratis dibatasi 1 blog. Upgrade ke Pro untuk multi-blog
            tanpa batas.
          </p>
        ) : (
          <form onSubmit={handleAdd} className="mt-3 space-y-3">
            <label className="block text-sm">
              <span className="font-semibold">Nama blog</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="mis. Crypton"
                required
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-900"
              />
            </label>
            <label className="block text-sm">
              <span className="font-semibold">URL RSS blog</span>
              <input
                value={rssUrl}
                onChange={(e) => setRssUrl(e.target.value)}
                placeholder="https://blogkamu.blogspot.com/feeds/posts/default"
                required
                inputMode="url"
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-900"
              />
            </label>
            <label className="block text-sm">
              <span className="font-semibold">Tujuan Telegram</span>
              <input
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="@namachannel, -1001234567890, atau ID chat"
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-900"
              />
              <span className="mt-1 block text-xs text-zinc-500">
                Channel, grup, atau chat pribadi — bisa diatur per blog.
                Kosongkan untuk memakai tujuan default (TELEGRAM_CHAT_ID).
                Bot harus jadi admin di channel/grup tujuan.
              </span>
            </label>
            <label className="block text-sm">
              <span className="font-semibold">Template pesan (opsional)</span>
              <input
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                placeholder="{title}&#10;{link}"
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-900"
              />
              <span className="mt-1 block text-xs text-zinc-500">
                Placeholder: {"{title}"} {"{link}"} {"{date}"}. Default: judul
                + link.
              </span>
            </label>
            <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-700">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={publishToMedium}
                  disabled={settings?.plan !== "pro"}
                  onChange={(e) => setPublishToMedium(e.target.checked)}
                />
                Juga terbitkan ke Medium{" "}
                <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  Pro
                </span>
              </label>
              {settings?.plan !== "pro" ? (
                <p className="mt-1 text-xs text-zinc-500">
                  Medium publish adalah fitur Pro (multi-platform). Set
                  BLOGFLOW_PLAN=pro di env untuk mengaktifkannya.
                </p>
              ) : (
                <>
                  <p className="mt-1 text-xs text-zinc-500">
                    Artikel diterbitkan sebagai ringkasan Bahasa Inggris
                    dengan canonical link ke artikel asli (blog Bahasa
                    Indonesia). Default: draft — cek dulu di Medium sebelum
                    dipublikasikan.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <label className="block text-sm">
                      <span className="font-semibold">Status</span>
                      <select
                        value={mediumPublishStatus}
                        onChange={(e) =>
                          setMediumPublishStatus(e.target.value)
                        }
                        className="mt-1 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-900"
                      >
                        <option value="draft">Draft</option>
                        <option value="public">Public</option>
                        <option value="unlisted">Unlisted</option>
                      </select>
                    </label>
                    <label className="block flex-1 text-sm">
                      <span className="font-semibold">Tag (opsional)</span>
                      <input
                        value={mediumTags}
                        onChange={(e) => setMediumTags(e.target.value)}
                        placeholder="crypto, tutorial — pisahkan dengan koma"
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-900"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50 sm:w-auto"
            >
              {saving ? "Menyimpan…" : "Tambah blog"}
            </button>
          </form>
        )}
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">Blog terhubung ({workflows.length})</h2>
          <button
            onClick={() => handleCheck()}
            disabled={checking || workflows.length === 0}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {checking ? "Mengecek…" : "Cek sekarang"}
          </button>
        </div>
        {loading ? (
          <p className="mt-3 text-sm text-zinc-500">Memuat…</p>
        ) : workflows.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">
            Belum ada blog. Tambahkan blog pertama di atas.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {workflows.map((w) => (
              <li
                key={w.id}
                className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{w.name}</p>
                    <p className="mt-1 break-all text-xs text-zinc-500">
                      {w.trigger.config.rssUrl}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Tujuan:{" "}
                      {w.actions.find((a) => a.type === "telegram-send-message")
                        ?.config.chatId ?? "—"}
                      {w.actions.some((a) => a.type === "medium-publish") &&
                        ` · Medium: ${
                          w.actions.find((a) => a.type === "medium-publish")
                            ?.config.publishStatus ?? "draft"
                        }`}{" "}
                      · Terakhir dicek: {formatTime(w.lastRunAt)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      w.enabled
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-zinc-200 text-zinc-600"
                    }`}
                  >
                    {w.enabled ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => handleCheck(w.id)}
                    disabled={checking || !w.enabled}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
                  >
                    Cek blog ini
                  </button>
                  <button
                    onClick={() => handleToggle(w)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold"
                  >
                    {w.enabled ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  <button
                    onClick={() => handleDelete(w)}
                    className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-600"
                  >
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-bold">Riwayat pengecekan</h2>
        {runs.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">
            Belum ada riwayat. Tekan “Cek sekarang” untuk menjalankan workflow
            pertama.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {runs.map((r) => (
              <li
                key={r.id}
                className="rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="font-semibold">{r.workflowName}</span>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {formatTime(r.startedAt)}
                  </span>
                </div>
                <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                  {STATUS_LABEL[r.status] ?? r.status} · {r.itemsShared}/
                  {r.itemsFound} terkirim
                  {r.error ? ` · ${r.error}` : ""}
                </p>
                {r.details.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-zinc-500">
                    {r.details.slice(0, 5).map((d, i) => (
                      <li key={i}>
                        {d.status === "shared" ? "✓" : "✗"} {d.title}
                        {d.error ? ` — ${d.error}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-bold">
          Fitur Pro{" "}
          <span className="ml-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            Terkunci
          </span>
        </h2>
        <ul className="mt-3 space-y-3">
          {PRO_FEATURES.map((f) => (
            <li
              key={f.id}
              className="rounded-lg border border-zinc-200 p-4 text-sm opacity-70 dark:border-zinc-700"
            >
              <span className="font-semibold">🔒 {f.label}</span>
              <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                {f.description}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">
          Pro Rp29rb/bulan — pembayaran dan aktivasi Pro menyusul setelah ada
          pengguna pertama.
        </p>
      </section>

      <footer className="mt-8 border-t border-zinc-200 pt-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
        <Link href="/" className="underline">
          ← Beranda BlogFlow
        </Link>
      </footer>
    </main>
  );
}
