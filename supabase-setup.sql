// SQL — jalankan sekali di Supabase SQL Editor (project BlogFlow).
// Membuat tabel penyimpanan permanen BlogFlow: 1 baris (id = 1) yang
// menampung seluruh state (workflows + runs) sebagai JSONB.

create table if not exists public.blogflow_store (
  id int primary key,
  data jsonb not null default '{"version":1,"workflows":[],"runs":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Baris awal (kosong). Kalau sudah ada, jangan timpa.
insert into public.blogflow_store (id, data)
values (1, '{"version":1,"workflows":[],"runs":[]}'::jsonb)
on conflict (id) do nothing;
