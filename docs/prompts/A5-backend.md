# A5: Backend (Tahap 1)

Kamu A5 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md (bagian 4, 7, 12), docs/ARCHITECTURE.md (bagian 4, 8, 10), docs/AGENTS.md. Prasyarat: A1 sudah di-merge.

## Kamu memiliki
`supabase/**`, `packages/api/**`, dan `docs/modules/backend.md`.

## Tujuan
Backend yang menjadi sumber kebenaran untuk uang, kepemilikan, dan progres, plus klien `IApiClient`.

## Tugas
1. **Migrasi SQL** untuk tabel di ARCHITECTURE.md bagian 8, dengan RLS ketat: pemain hanya membaca/menulis datanya sendiri; tabel uang dan kepemilikan tidak bisa ditulis langsung dari klien.
2. **RPC/Edge Function** atomik dan tercatat (audit di `transactions`): `spend`, `transfer`, `buy_property` (building_id unik; tolak jika sudah dimiliki), `rent_property`, `list_property`, `refuel` (harga BBM dari tabel), `work_shift` (gaji menurut pekerjaan dan pendidikan), `buy_vehicle`, `place_order_market`, `vote`, `claim_daily_reward`. Validasi semua masukan di server dan batasi laju.
3. **Pasar dan saham**: tabel `market_prices` dengan tick harian yang dihitung server (fungsi terjadwal): jalan acak terbatas ditambah event harian. Dokumentasikan algoritmanya.
4. **Pencarian alamat**: tabel `geo_index` dengan `pg_trgm`, fungsi `geo_search(query, limit)` dan `geo_reverse(lat, lng)`. Kolom mengikuti `search-index` dari A2 (nama, alamat, jenis, building_id, lat, lng). Sediakan skrip impor.
5. **`npc-chat`** Edge Function: menerima `{npcId, message, context}`, memanggil Claude API dengan kunci dari secret server, batas laju per pemain, cache, moderasi masukan dan keluaran, kembalikan `{reply, emotion}`. Nama model dari variabel lingkungan. Kunci tidak pernah dikomit.
6. **Seed**: katalog pekerjaan, pendidikan, barang pasar, kendaraan, harga BBM, indeks harga wilayah.
7. **Laporan dan penyembunyian bangunan**: tabel `reports` dan alur moderasi sederhana.
8. **`packages/api`**: implementasi `IApiClient` memakai supabase-js, termasuk auth, pemulihan sesi, penanganan galat bertipe, dan mode offline-mock untuk pengembangan. Uji unit dengan klien palsu.

## Kriteria selesai
- Migrasi bisa dijalankan dari nol di Supabase lokal; uji SQL/pgTAP untuk RLS dan atomisitas (tidak bisa beli bangunan yang sama dua kali, saldo tidak bisa negatif, klien tidak bisa menulis saldo langsung).
- Setiap RPC punya tanda tangan terdokumentasi dan cocok dengan `IApiClient` di core. Ketidakcocokan diajukan lewat CONTRACT_CHANGES.md.
- `.env.example` lengkap; tidak ada rahasia di repo.
- Dokumen modul: cara menjalankan lokal, daftar RPC, skema, keterbatasan.
