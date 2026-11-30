# Aturan Kerja 8 Claude Paralel

## Peran

- **Arsitek**: Claude utama (percakapan perancangan bersama Ron). Memiliki kontrak (docs/ARCHITECTURE.md, packages/core lewat A1), menjawab permintaan perubahan kontrak, dan memutuskan urutan merge.
- **A1 sampai A8**: Claude pelaksana, masing-masing memiliki tepat satu bagian repo.
- **Ron**: menjalankan prompt, membawa laporan dan permintaan perubahan ke Arsitek, dan menyetujui push.

## Kepemilikan folder

Hanya boleh menyunting folder milik sendiri. Folder milik orang lain hanya dibaca.

| Agen | Nama | Memiliki | Prompt |
|---|---|---|---|
| A1 | Fondasi dan integrasi | root (package.json, tsconfig, .github), `packages/core/**`, `apps/web/**`, `assets/**`, `docs/**` kecuali yang di bawah | prompts/A1-fondasi.md |
| A2 | Pipeline data | `tools/data-pipeline/**` | prompts/A2-pipeline-data.md |
| A3 | Render dunia | `packages/world/**`, `docs/modules/world.md` | prompts/A3-dunia.md |
| A4 | Kendaraan | `packages/vehicle/**`, `docs/modules/vehicle.md` | prompts/A4-kendaraan.md |
| A5 | Backend | `supabase/**`, `packages/api/**`, `docs/modules/backend.md` | prompts/A5-backend.md |
| A6 | Gameplay | `packages/gameplay/**`, `docs/modules/gameplay.md` | prompts/A6-gameplay.md |
| A7 | UI dan peta | `packages/ui/**`, `packages/map/**`, `docs/modules/ui.md` | prompts/A7-ui-peta.md |
| A8 | Multiplayer dan NPC | `packages/net/**`, `packages/npc/**`, `server/realtime/**`, `docs/modules/net-npc.md` | prompts/A8-multiplayer-npc.md |

`docs/prompts/**` dimiliki Arsitek.

## Urutan tahap

```
Tahap 0:  A1                      (sendirian; tunggu selesai dan di-merge)
Tahap 1:  A2  A3  A4  A5          (paralel; hanya bergantung pada core dan mock)
Tahap 2:  A6  A7  A8              (paralel; mulai setelah antarmuka tahap 1 stabil)
Tahap 3:  A1 (integrasi), lalu semua memperbaiki bug di foldernya sendiri
```

Urutan merge ke `main`: A1, lalu A2/A3/A4/A5 (urutan bebas, tidak ada folder yang tumpang tindih), lalu A6/A7/A8, lalu integrasi A1.

Jika Ron ingin lebih cepat, tahap 2 boleh mulai bersamaan dengan tahap 1 karena semua layanan punya mock di core. Risikonya lebih banyak permintaan perubahan kontrak.

## Aturan bersama (berlaku untuk semua agen)

1. Baca dulu docs/DESIGN.md, docs/ARCHITECTURE.md, docs/AGENTS.md, dan prompt agenmu.
2. Sunting hanya folder milikmu. Jangan menyentuh `packages/core`, root, atau folder agen lain.
3. Impor hanya `@bumi/core` dan pustaka luar. Akses modul lain lewat `GameContext` dan event bus.
4. Butuh perubahan kontrak? Tulis usulan di docs/CONTRACT_CHANGES.md (tambah di bagian bawah, jangan menghapus entri lain), hentikan pekerjaan yang bergantung padanya, dan minta Ron meneruskan ke Arsitek. Jangan mengubah core sendiri.
5. Git: kerja di branch `agent/aN-nama` (contoh `agent/a3-dunia`). Komit lokal secukupnya. **Jangan push tanpa persetujuan Ron.** Kumpulkan perubahan dalam satu commit dan push sekali di akhir sesi setelah Ron setuju.
6. Jangan mengomit rahasia (kunci API, token). Hanya `.env.example`.
7. TypeScript strict, tanpa `any`. Teks yang dilihat pemain berbahasa Indonesia; identifier berbahasa Inggris.
8. Setiap modul punya harness mandiri (`dev.html` atau skrip CLI), uji unit, dan dokumen modul di `docs/modules/<nama>.md`.
9. Tulis laporan dengan menyebut apa yang berubah saja, jangan menempel ulang seluruh file.

## Definisi selesai

- `npm run typecheck`, `npm run lint`, dan `npm test` lulus untuk paketmu.
- Harness mandiri berjalan dan didemokan lewat perintah yang tertulis di dokumen modul.
- Dokumen modul memuat: tujuan, cara menjalankan, API publik, keterbatasan.
- Tidak ada perubahan di luar folder milikmu (cek dengan `git diff --stat`).

## Format laporan ke Ron (untuk diteruskan ke Arsitek)

```
LAPORAN A<n> <nama>
Status: selesai | sebagian | terblokir
Yang dibuat: (ringkas)
Cara menjalankan: (perintah)
Hasil uji: (lulus/gagal + angka performa bila relevan)
Keterbatasan: (jujur)
Permintaan perubahan kontrak: (ada/tidak, rujuk CONTRACT_CHANGES.md)
Saran berikutnya:
```
