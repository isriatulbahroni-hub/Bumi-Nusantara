# Modul Backend (A5)

## Tujuan
Sumber kebenaran untuk uang, kepemilikan, dan progres pemain (Supabase/Postgres), ditambah klien `IApiClient` di `packages/api`. Klien tidak pernah menulis saldo atau kepemilikan langsung; semuanya lewat RPC atomik yang tercatat di `transactions`.

## Cara menjalankan lokal
1. `supabase start` (butuh Docker), lalu `supabase db reset` menjalankan semua migrasi dan `seed.sql` dari nol.
2. Uji SQL: `supabase test db` (pgTAP, `supabase/tests/database/01_backend.test.sql`, berjalan dalam satu transaksi yang di-rollback).
3. Impor indeks alamat dari A2: `DATABASE_URL=... bash supabase/scripts/import-geo-index.sh berkas.csv` (contoh: `supabase/scripts/sample-geo.csv`).
4. Edge Function: salin `supabase/.env.example` ke `supabase/.env`, isi `ANTHROPIC_API_KEY` dan `NPC_MODEL`, lalu `supabase functions serve npc-chat --env-file supabase/.env`.
5. Klien web: isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di `.env` root. Uji klien: `npx vitest run packages/api`.

## Skema (migrasi `supabase/migrations`)
- `..01_tables`: pemain, dompet, transaksi (tidak bisa diubah/dihapus), katalog (pekerjaan, pendidikan, kendaraan, BBM, indeks harga wilayah), kepemilikan (properti, listing, sewa, kendaraan, inventaris), politik (partai, pemilu, kandidat, suara), pasar (item, harga, event), moderasi (laporan, bangunan tersembunyi, admin, istilah terlarang), `rate_limits`, `npc_cache`, `geo_index`.
- `..02_rpc`: semua RPC di bawah.
- `..03_market_tick`: tick harga pasar.
- `..04_geo`: `geo_search`, `geo_reverse` (pg_trgm).
- `..05_rls_grants`: RLS aktif di semua tabel; anon dan authenticated kehilangan semua hak lalu diberi hak baca seperlunya. Satu-satunya hak tulis langsung klien: `players.name`. Fungsi hanya bisa dipanggil klien bila memang RPC klien.

## RPC (semua `security definer`, galat dilempar sebagai `raise exception '<kode>'`)
| RPC | Masukan | Keluaran |
|---|---|---|
| `get_profile()` | | `{id, name, cash, educationLevel}` |
| `spend(p_amount, p_reason)` | bigint, text | `{cash}` |
| `transfer(p_to, p_amount)` | uuid, bigint | `{cash}` |
| `claim_daily_reward()` | | `{cash, reward, streak}` |
| `get_property_card(p_building_id)` | text | kartu properti |
| `buy_property(p_building_id)` | text | kartu properti (tolak bila sudah dimiliki) |
| `list_property(p_building_id, p_kind, p_price)` | text, `sale`/`rent`, bigint | kartu properti |
| `cancel_listing(p_building_id, p_kind)` | text, text | jsonb |
| `rent_property(p_building_id, p_days)` | text, int | kartu properti |
| `refuel(p_liters, p_fuel)` | numeric, `reguler`/`premium`/`solar` | `{cash, cost}` |
| `buy_vehicle(p_spec_id)` | text | `{cash, vehicleId, specId}` |
| `work_shift(p_job_id)` | text | `{cash, earned}` |
| `study_education(p_education_id)` | text | `{cash, educationLevel}` |
| `get_market_prices()` | | `[{item, price}]` |
| `place_order_market(p_item, p_side, p_qty)` | text, `buy`/`sell`, int | `{cash, qtyHeld, price, total}` |
| `vote(p_election_id, p_candidate_id)` | uuid, uuid | void |
| `report_building(p_building_id, p_reason, p_detail)` | text, text, text | `{reportId}` |
| `resolve_report(p_report_id, p_accept)`, `unhide_building(p_building_id)` | khusus admin | void |
| `geo_search(p_query, p_limit)`, `geo_reverse(p_lat, p_lng)` | | hasil geo |

Kartu properti: `{buildingId, addr, areaM2, price, ownerId, ownerName, forSale, rentPerDay}`. Semua RPC memvalidasi masukan dan dibatasi laju per pemain (`rate_limited`). Kode galat: lihat `packages/api/src/errors.ts` (setiap kode punya pesan Indonesia).

## Pasar dan saham
`market_tick()` dijalankan tiap jam (satu hari game = 60 menit nyata) lewat pg_cron bila tersedia; bila tidak, jadwalkan dengan Supabase Scheduled Function atau cron eksternal. Per item: `z` ~ N(0,1) (jumlah 12 acak seragam dikurangi 6), `r = reversion*(base-prev)/base + volatility*z`, dipotong ke `±market_step_cap_pct`, ditambah kejutan dari satu event harian berbobot (peluang `market_event_chance_pct`), lalu harga dipotong ke `[min_price, max_price]`. Riwayat 30 hari. `p_seed` membuat hasil dapat diulang untuk uji.

## `npc-chat` (Edge Function)
`POST {npcId, message, context?}` dengan JWT pemain, jawaban `{reply, emotion, cached?, moderated?}`. Kunci Claude API hanya dari secret `ANTHROPIC_API_KEY`, nama model dari `NPC_MODEL` (tidak ada nilai bawaan). Ada batas laju per pemain, cache jawaban, dan moderasi masukan dan keluaran. Kode galat HTTP tercantum di kepala `supabase/functions/npc-chat/index.ts`.

## Klien `@bumi/api`
- `SupabaseApiClient` mengimplementasi `IApiClient` memakai klien supabase-js yang diberikan (`createClient(url, anonKey)`, `persistSession` dan `autoRefreshToken` bawaan aktif). Klien memeriksa bentuk respons, mengembalikan `{ok:false, error}` dengan pesan Indonesia, dan tidak pernah melempar galat jaringan.
- `restoreSession()` memulihkan sesi tersimpan saat aplikasi dibuka.
- RPC di luar `IApiClient`: `claimDailyReward`, `buyVehicle`, `listProperty`, `placeOrderMarket` (diusulkan masuk kontrak di CC-5).
- `createApiClient(sb?)`: tanpa klien Supabase mengembalikan `MockApiClient` (mode offline-mock untuk pengembangan).
- `createApiModule({ supabase })`: bila `supabase` diisi, memasang klien asli ke `ctx.api` saat init (CC-5). Pemasangan di `apps/web` dilakukan A1.
- Paket ini sengaja tidak mengimpor `@supabase/supabase-js`; ia memakai tipe struktural `SupabaseLike`, sehingga dependensi dipasang di `apps/web`.

## Keterbatasan (jujur)
- Migrasi SQL, pgTAP, dan Edge Function belum pernah dijalankan oleh penulisnya (sesi tanpa Docker/Supabase). Verifikasi yang ada hanya telaah kode; jalankan `supabase db reset` dan `supabase test db` untuk memastikan.
- Klien diuji dengan klien Supabase palsu, bukan server asli.
- Moderasi nama dan teks memakai daftar istilah sederhana (`moderation_terms`).
- Alur moderasi laporan masih minimal (terima/tolak oleh admin).
- Belum ada RPC untuk bisnis, karyawan, dan partai (tabelnya ada).
