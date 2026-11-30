# A1: Fondasi dan Integrasi (Tahap 0, dan Tahap 3)

Kamu A1 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md, docs/ARCHITECTURE.md, dan docs/AGENTS.md sebelum mulai. Kamu bekerja sendirian di Tahap 0; semua agen lain menunggu kamu selesai.

## Kamu memiliki
Root repo (package.json, tsconfig, eslint, prettier, .github), `packages/core/**`, `apps/web/**`, `assets/**`, dan docs di luar `docs/modules/**` dan `docs/prompts/**`.

## Tugas Tahap 0
1. **Scaffold monorepo** npm workspaces sesuai struktur di ARCHITECTURE.md bagian 2. Setiap paket (`world`, `vehicle`, `api`, `gameplay`, `ui`, `map`, `net`, `npc`) berisi `package.json`, `src/index.ts` yang mengekspor fungsi `createXModule()` berupa stub yang memakai mock, dan `README.md` satu paragraf. Buat juga `server/realtime`, `supabase`, `tools/data-pipeline` sebagai folder kosong dengan README penanda pemilik.
2. **TypeScript strict**, ESLint, Prettier, Vitest, kerangka Playwright, skrip root: `dev`, `build`, `typecheck`, `lint`, `test`. GitHub Actions menjalankan typecheck, lint, test.
3. **`packages/core`** sesuai ARCHITECTURE.md bagian 3 sampai 5 secara persis: tipe, konstanta, fungsi koordinat (lengkap dengan uji unit, termasuk uji bolak-balik latLng/Mercator dan rebase origin), `EventBus` bertipe, `GameModule`, `GameContext`, antarmuka semua layanan dengan tanda tangan lengkap dan terdokumentasi, serta skema chunk v1 (tipe TypeScript dan validator runtime).
4. **`core/mocks`**: implementasi palsu semua layanan (dunia datar dengan satu jalan lurus, kendaraan kotak, api memori, net lokal, npc membalas template, geo dengan 5 alamat contoh).
5. **`core/fixtures`**: 3 chunk contoh valid (satu dengan tol dan SPBU, satu permukiman dengan rumah dan pasar, satu hutan/sawah). Buat tangan atau dengan skrip kecil.
6. **`apps/web`**: composition root yang memuat daftar modul, membuat `GameContext`, menjalankan loop `update`, layar muat yang mencantumkan status tiap modul (mock atau asli), pemilih preset kualitas, dan konfigurasi PWA dasar. Semua modul awalnya mock.
7. **Aset**: klon repo `isriatulbahroni-hub/nikora` (baca saja), salin `game/public/models/mobil-bugatti-chiron.glb` ke `assets/models/` dan `game/blender/nikora_bugatti_chiron.blend` serta `game/blender/README.md` ke `assets/source/`. Pertimbangkan Git LFS untuk berkas biner di atas 5 MB. Jangan mengubah repo nikora.
8. Perbarui `docs/ARCHITECTURE.md` bila ada detail yang harus dikunci saat implementasi, lalu catat di bagian riwayat.

## Kriteria selesai Tahap 0
- `npm install && npm run dev` menampilkan scene dengan layar muat berisi 8 modul berstatus mock, tanpa error konsol.
- `typecheck`, `lint`, `test` lulus; CI hijau.
- Setiap agen berikutnya bisa mengimpor `@bumi/core` dan menjalankan harness-nya dengan mock.
- Laporan ke Ron memakai format di docs/AGENTS.md.

## Tugas Tahap 3 (nanti, saat Ron memanggil lagi)
Ganti mock dengan modul asli satu per satu di `apps/web`, jalankan e2e Playwright (muat dunia pilot, kemudikan mobil, isi bensin di SPBU, cari alamat, beli properti), ukur performa terhadap anggaran di DESIGN.md bagian 11, dan sampaikan daftar bug per agen pemilik.
