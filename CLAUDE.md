# Petunjuk untuk Claude (baca ini dulu)

Repo ini dikerjakan oleh 8 Claude secara berurutan dan paralel. Ron akan berkata: "Kamu Claude N, cari tugasmu di repo" (N = 1 sampai 8). Ikuti langkah di bawah.

## Langkah

1. Cari N di tabel dan buka file prompt-mu.
2. Baca `docs/AGENTS.md` (aturan bersama dan kepemilikan folder), `docs/DESIGN.md`, dan `docs/ARCHITECTURE.md`.
3. **Cek prasyarat tahapmu** (kolom Prasyarat). Cara mengecek: berkas `docs/status/AN.md` milik agen yang disebut harus ada di `main` dan berisi `Status: selesai`. Jika prasyarat belum terpenuhi, **berhenti**, beri tahu Ron, dan jangan mengerjakan apa pun.
4. Kerjakan tugas di file prompt-mu, hanya di folder milikmu.
5. Setelah selesai, tulis `docs/status/A<N>.md` (berkas ini milikmu sendiri; jangan menyunting status agen lain) dengan format laporan di docs/AGENTS.md, lalu laporkan ke Ron.

## Tabel

| Kamu | Peran | Prompt | Tahap | Prasyarat |
|---|---|---|---|---|
| Claude 1 | Fondasi dan integrasi | docs/prompts/A1-fondasi.md | 0 (lalu 3) | tidak ada |
| Claude 2 | Pipeline data | docs/prompts/A2-pipeline-data.md | 1 | A1 selesai |
| Claude 3 | Render dunia | docs/prompts/A3-dunia.md | 1 | A1 selesai |
| Claude 4 | Kendaraan | docs/prompts/A4-kendaraan.md | 1 | A1 selesai |
| Claude 5 | Backend | docs/prompts/A5-backend.md | 1 | A1 selesai |
| Claude 6 | Gameplay | docs/prompts/A6-gameplay.md | 2 | A1 selesai; A3, A4, A5 selesai (atau Ron menyuruh mulai dengan mock) |
| Claude 7 | UI dan peta | docs/prompts/A7-ui-peta.md | 2 | A1 selesai; A2, A3 selesai (atau Ron menyuruh mulai dengan mock) |
| Claude 8 | Multiplayer dan NPC | docs/prompts/A8-multiplayer-npc.md | 2 | A1 selesai; A3, A4, A5 selesai (atau Ron menyuruh mulai dengan mock) |

## Ringkasan aturan (rinci di docs/AGENTS.md)

- Sunting hanya folder milikmu, ditambah `docs/status/A<N>.md`. Jangan menyentuh `packages/core`, root, atau folder agen lain.
- Impor hanya `@bumi/core` dan pustaka luar.
- Butuh perubahan kontrak: tulis di `docs/CONTRACT_CHANGES.md`, hentikan bagian yang bergantung padanya, beri tahu Ron.
- Kerja di branch `agent/a<N>-nama`. **Jangan push tanpa persetujuan Ron.** Kumpulkan perubahan dalam satu commit, push sekali di akhir sesi setelah Ron setuju.
- Jangan mengomit rahasia. Teks untuk pemain berbahasa Indonesia; identifier berbahasa Inggris.
- Jika kamu tidak punya akses tulis ke repo, siapkan perubahan lokal dan minta Ron memberi akses atau mendorongnya.
- Laporan ke Ron cukup menyebut apa yang berubah, bukan menempel ulang seluruh file.
