# Petunjuk untuk Claude (baca ini dulu)

Repo ini dikerjakan oleh 8 Claude secara paralel. Ron akan berkata: "Kamu Claude N, cari tugasmu di repo" (N = 1 sampai 8). Ikuti langkah di bawah.

## Arah saat ini: Gelombang 1 (Unreal Engine 5)

Tugas aktif ada di tabel **Gelombang 1**. Tabel "Arsip" di bawahnya adalah arah browser lama dan **tidak dikerjakan lagi** kecuali Ron menyuruh.

### Langkah

1. Cari N di tabel Gelombang 1 dan buka file prompt-mu.
2. Baca `docs/prompts/G1-ATURAN.md` (aturan bersama dan kepemilikan folder), lalu prompt-mu.
3. Kerjakan hanya di folder milikmu.
4. Setelah selesai, tulis `docs/status/G1-A<N>.md` (milikmu sendiri) dengan format laporan di G1-ATURAN.md, lalu laporkan ke Ron.

### Tabel Gelombang 1

| Kamu | Peran | Prompt |
|---|---|---|
| Claude 1 | Arsitektur dan fondasi | docs/prompts/G1-A1-arsitektur.md |
| Claude 2 | Pipeline data peta | docs/prompts/G1-A2-data-peta.md |
| Claude 3 | Dunia (klien Unreal) | docs/prompts/G1-A3-dunia.md |
| Claude 4 | Kendaraan | docs/prompts/G1-A4-kendaraan.md |
| Claude 5 | Backend dan server dunia bersama | docs/prompts/G1-A5-backend.md |
| Claude 6 | Cuaca, waktu, dan bencana | docs/prompts/G1-A6-cuaca.md |
| Claude 7 | Karakter, NPC, dan lalu lintas | docs/prompts/G1-A7-karakter-npc.md |
| Claude 8 | UI, aset, dan performa laptop/HP | docs/prompts/G1-A8-ui-aset.md |

Semua agen gelombang 1 boleh mulai bersamaan. Ketergantungan antar agen ditangani lewat kontrak tertulis (lihat G1-ATURAN.md), bukan dengan menunggu.

## Ringkasan aturan (rinci di docs/prompts/G1-ATURAN.md)

- Sunting hanya folder milikmu, ditambah `docs/status/G1-A<N>.md`.
- Butuh perubahan kontrak: tulis di `docs/CONTRACT_CHANGES.md`, hentikan bagian yang bergantung padanya, beri tahu Ron.
- Kerja di branch `agent/g1-a<N>-nama`, buka PR ke `main`. **Jangan push langsung ke main dan jangan push tanpa persetujuan Ron.**
- Jangan mengomit rahasia. Teks untuk pemain berbahasa Indonesia; identifier berbahasa Inggris.
- Jangan mengarang hasil. Yang belum bisa dikompilasi atau diuji harus ditulis jelas sebagai belum teruji.
- Jika kamu tidak punya akses tulis ke repo, siapkan perubahan lokal dan minta Ron memberi akses atau mendorongnya.
- Laporan ke Ron cukup menyebut apa yang berubah, bukan menempel ulang seluruh file.

## Arsip: tabel arah browser (tidak aktif)

| Kamu | Peran | Prompt | Tahap |
|---|---|---|---|
| Claude 1 | Fondasi dan integrasi | docs/prompts/A1-fondasi.md | 0 (lalu 3) |
| Claude 2 | Pipeline data | docs/prompts/A2-pipeline-data.md | 1 |
| Claude 3 | Render dunia | docs/prompts/A3-dunia.md | 1 |
| Claude 4 | Kendaraan | docs/prompts/A4-kendaraan.md | 1 |
| Claude 5 | Backend | docs/prompts/A5-backend.md | 1 |
| Claude 6 | Gameplay | docs/prompts/A6-gameplay.md | 2 |
| Claude 7 | UI dan peta | docs/prompts/A7-ui-peta.md | 2 |
| Claude 8 | Multiplayer dan NPC | docs/prompts/A8-multiplayer-npc.md | 2 |

Aturan arsip ada di `docs/AGENTS.md`.
