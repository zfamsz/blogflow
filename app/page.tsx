import Link from "next/link";

const FREE_FEATURES = [
  "Auto-share artikel baru ke Telegram",
  "1 blog (1 workflow)",
  "Jadwal cek otomatis tiap hari",
  "Tombol “Cek sekarang” manual",
  "Riwayat posting",
];

const PRO_FEATURES = [
  "Multi-blog tanpa batas",
  "Multi-platform (Facebook, Medium, LinkedIn)",
  "AI caption + hashtag",
  "Bulk scheduling",
  "Analitik klik & engagement",
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <header className="text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">
          BlogFlow
        </p>
        <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
          Tulis sekali, otomatis tersebar.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Hubungkan RSS blog kamu, dan setiap artikel baru otomatis terkirim
          ke Telegram. Tanpa share manual, tanpa buka banyak aplikasi.
        </p>
        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="w-full rounded-lg bg-emerald-600 px-5 py-3 text-center font-semibold text-white sm:w-auto"
          >
            Buka Dashboard
          </Link>
          <a
            href="https://github.com/zfamsz/blogflow"
            target="_blank"
            rel="noreferrer"
            className="w-full rounded-lg border border-zinc-300 px-5 py-3 text-center font-semibold sm:w-auto"
          >
            Lihat Kode (GitHub)
          </a>
        </div>
      </header>

      <section className="mt-12">
        <h2 className="text-xl font-bold">Cara kerja</h2>
        <ol className="mt-4 space-y-3">
          <li className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
            <span className="font-semibold">1. Hubungkan blog</span>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              Masukkan URL RSS blog kamu dan tujuan Telegram (channel, grup,
              atau chat pribadi).
            </p>
          </li>
          <li className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
            <span className="font-semibold">2. BlogFlow mengecek otomatis</span>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              Setiap hari BlogFlow mengecek feed RSS. Artikel baru langsung
              terdeteksi — atau tekan “Cek sekarang” kapan saja.
            </p>
          </li>
          <li className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
            <span className="font-semibold">3. Artikel tersebar sendiri</span>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              Judul + link artikel otomatis terkirim ke Telegram tujuanmu.
            </p>
          </li>
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">Gratis vs Pro</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
            <h3 className="font-bold">Gratis (Open-Core)</h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              Inti BlogFlow open source di GitHub.
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {FREE_FEATURES.map((f) => (
                <li key={f}>✓ {f}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm font-semibold">Rp0</p>
          </div>
          <div className="rounded-lg border border-emerald-600 p-4">
            <h3 className="font-bold">
              Pro{" "}
              <span className="ml-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Segera hadir
              </span>
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              Buat yang butuh lebih dari satu blog dan platform.
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {PRO_FEATURES.map((f) => (
                <li key={f}>🔒 {f}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm font-semibold">Rp29rb/bulan</p>
          </div>
        </div>
      </section>

      <section className="mt-12 rounded-lg bg-zinc-100 p-4 text-sm leading-relaxed dark:bg-zinc-800">
        <h2 className="font-bold">Dibangun sebagai mesin workflow generik</h2>
        <p className="mt-2 text-zinc-600 dark:text-zinc-300">
          Di balik layar, BlogFlow adalah mesin workflow trigger → aksi.
          Template pertama adalah RSS blog → Telegram. Trigger dan aksi baru
          (jadwal, webhook, X, Facebook, dan lainnya) bisa ditambahkan tanpa
          mengubah mesinnya — fondasi untuk alat otomasi umum di masa depan.
        </p>
      </section>

      <footer className="mt-12 border-t border-zinc-200 pt-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
        BlogFlow oleh zfamsz · Lisensi MIT ·{" "}
        <a
          href="https://github.com/zfamsz/blogflow"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          github.com/zfamsz/blogflow
        </a>
      </footer>
    </main>
  );
}
