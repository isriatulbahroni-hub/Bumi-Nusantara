-- Seed Bumi Nusantara (A5). Dijalankan otomatis oleh `supabase db reset`.
-- Semua angka adalah PENYEIMBANG AWAL yang mudah diubah; bukan data final.

-- ---------- Konfigurasi ----------
insert into public.game_config (key, value, note) values
  ('start_cash',            1000000, 'Saldo awal pemain baru (Rp)'),
  ('daily_reward_base',       20000, 'Hadiah harian dasar (Rp); +5.000 per hari beruntun, maks. +30.000'),
  ('shift_cooldown_s',          600, 'Jeda antar shift kerja (detik nyata)'),
  ('default_area_m2',            36, 'Luas bawaan bangunan tanpa data luas'),
  ('max_vehicles',               20, 'Maks. kendaraan per pemain'),
  ('auto_hide_reports',           5, 'Jumlah pelapor berbeda (privasi) yang menyembunyikan bangunan otomatis'),
  ('market_step_cap_pct',        15, 'Batas perubahan harga acak per tick (%)'),
  ('market_event_chance_pct',    10, 'Peluang event pasar per tick (%)')
on conflict (key) do update set value = excluded.value, note = excluded.note;

-- Daftar awal saja; operator wajib memperluas sesuai kebutuhan moderasi.
insert into public.moderation_terms (term) values
  ('anjing'), ('bangsat'), ('kontol'), ('memek'), ('ngentot'), ('goblok'), ('tolol'), ('jancok')
on conflict do nothing;

-- ---------- Pendidikan dan pekerjaan ----------
insert into public.education_catalog (id, name, level, cost) values
  ('sma',  'SMA/SMK',        1,   300000),
  ('d3',   'Diploma 3',      2,  1200000),
  ('s1',   'Sarjana (S1)',   3,  2500000),
  ('s2',   'Magister (S2)',  4,  5000000)
on conflict (id) do update set name = excluded.name, level = excluded.level, cost = excluded.cost;

insert into public.jobs_catalog (id, name, min_education, base_wage, tier) values
  ('pedagang_pasar', 'Pedagang pasar',     0, 130000, 1),
  ('kurir',          'Kurir',              0, 140000, 1),
  ('ojol',           'Pengemudi ojek online', 0, 150000, 1),
  ('kasir',          'Kasir minimarket',   1, 180000, 1),
  ('teknisi',        'Teknisi',            1, 220000, 2),
  ('perawat',        'Perawat',            2, 260000, 2),
  ('guru',           'Guru',               3, 300000, 2),
  ('programmer',     'Programmer',         3, 450000, 3),
  ('manajer',        'Manajer',            3, 500000, 3),
  ('dokter',         'Dokter',             4, 700000, 4),
  ('direktur',       'Direktur',           4, 900000, 5)
on conflict (id) do update
  set name = excluded.name, min_education = excluded.min_education,
      base_wage = excluded.base_wage, tier = excluded.tier;

-- ---------- Kendaraan ----------
-- spec_id harus disamakan dengan spesifikasi kendaraan A4 saat integrasi.
insert into public.vehicle_catalog (spec_id, display_name, price, fuel_capacity_l) values
  ('motor_bebek',     'Motor Bebek',      800000,  4.5),
  ('hatchback_kota',  'Hatchback Kota',  2500000, 40),
  ('sedan_keluarga',  'Sedan Keluarga',  4000000, 50),
  ('pickup_bak',      'Pickup Bak',      3500000, 55),
  ('angkot',          'Angkot',          3000000, 45),
  ('truk_sedang',     'Truk Sedang',     6000000, 100),
  ('hypercar_chiron', 'Hypercar Chiron', 100000000, 100)
on conflict (spec_id) do update
  set display_name = excluded.display_name, price = excluded.price, fuel_capacity_l = excluded.fuel_capacity_l;

insert into public.fuel_prices (fuel_type, price_per_liter) values
  ('reguler', 10000), ('premium', 12500), ('solar', 6800)
on conflict (fuel_type) do update set price_per_liter = excluded.price_per_liter;

-- ---------- Indeks harga wilayah (Rp per m2 footprint) ----------
-- Kunci region (huruf kecil) harus sama dengan kolom region pada geo_index dari pipeline A2.
insert into public.region_price_index (region, price_per_m2) values
  ('default',    2000),
  ('jakarta',   15000),
  ('bogor',      6000),
  ('depok',      7000),
  ('bekasi',     6500),
  ('tangerang',  7000),
  ('bandung',    8000),
  ('yogyakarta', 7000),
  ('surabaya',   9000),
  ('medan',      6000),
  ('denpasar',  12000)
on conflict (region) do update set price_per_m2 = excluded.price_per_m2;

-- ---------- Misi (katalog) ----------
insert into public.missions (id, title, description, reward, daily) values
  ('kerja_sekali',  'Satu shift kerja',   'Selesaikan satu shift kerja hari ini.', 20000, true),
  ('isi_bensin',    'Isi bensin',         'Isi bensin di SPBU mana pun.',           10000, true),
  ('cari_rumah',    'Cari rumah impian',  'Cari satu alamat lewat kolom pencarian.', 5000, true)
on conflict (id) do update
  set title = excluded.title, description = excluded.description, reward = excluded.reward, daily = excluded.daily;

-- ---------- Pasar dan saham (fiktif) ----------
insert into public.market_items (item, kind, base_price, volatility, reversion, min_price, max_price) values
  ('beras',              'barang',  14000, 0.015, 0.10,  9000,  22000),
  ('minyak goreng',      'barang',  18000, 0.020, 0.10, 11000,  28000),
  ('gula',               'barang',  16000, 0.015, 0.10, 10000,  24000),
  ('telur',              'barang',  28000, 0.025, 0.10, 18000,  42000),
  ('daging ayam',        'barang',  38000, 0.025, 0.10, 24000,  56000),
  ('cabai',              'barang',  40000, 0.080, 0.15, 15000, 120000),
  ('bawang merah',       'barang',  35000, 0.060, 0.15, 14000,  90000),
  ('Indeks Nusantara',   'saham',    7000, 0.012, 0.05,  4000,  12000),
  ('Bank Nusa',          'saham',    5000, 0.020, 0.05,  2000,  10000),
  ('Tani Makmur',        'saham',    1500, 0.030, 0.05,   500,   4000),
  ('Telko Nusa',         'saham',    3000, 0.025, 0.05,  1200,   7000)
on conflict (item) do update
  set kind = excluded.kind, base_price = excluded.base_price, volatility = excluded.volatility,
      reversion = excluded.reversion, min_price = excluded.min_price, max_price = excluded.max_price;

-- market_events tidak punya kunci alami; isi hanya bila kosong agar seed idempoten.
insert into public.market_events (label, applies_to, shock_min, shock_max, weight)
select * from (values
  ('Panen raya',                   'barang', -0.12::numeric, -0.03::numeric, 2),
  ('Gagal panen',                  'barang',  0.05::numeric,  0.20::numeric, 2),
  ('Permintaan hari raya naik',    'barang',  0.03::numeric,  0.12::numeric, 2),
  ('Kabar baik ekonomi',           'saham',   0.02::numeric,  0.08::numeric, 2),
  ('Kabar buruk pasar',            'saham',  -0.10::numeric, -0.03::numeric, 2),
  ('Pengumuman suku bunga',        'semua',  -0.04::numeric,  0.04::numeric, 1)
) as e (label, applies_to, shock_min, shock_max, weight)
where not exists (select 1 from public.market_events);

-- ---------- Persona NPC ----------
insert into public.npc_personas (id, name, persona) values
  ('ibu_warung', 'Bu Sari',
   'Pemilik warung makan sederhana di pinggir jalan. Ramah, cerewet, suka bercerita soal harga bahan pokok dan cuaca. Menyapa dengan "Mas/Mbak".'),
  ('pak_satpam', 'Pak Darto',
   'Satpam komplek perumahan. Tegas tapi sopan, hafal wajah warga, suka memberi arah dan peringatan keselamatan berkendara.'),
  ('ojol_budi', 'Budi',
   'Pengemudi ojek online muda. Santai, tahu jalan tikus dan jalan tol, sering mengeluh soal macet dan harga bensin.'),
  ('mbak_kasir', 'Mbak Rina',
   'Kasir minimarket. Sopan dan cekatan, menawarkan promo, tahu barang apa yang sedang murah atau mahal.')
on conflict (id) do update set name = excluded.name, persona = excluded.persona;

-- Harga pasar awal (tanpa ini tidak ada harga sampai tick pertama). Seed -> hasil dapat diulang.
select public.market_tick(now(), 0.42);
