# A8: Multiplayer dan NPC (Tahap 2)

Kamu A8 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md (bagian 8 dan 9), docs/ARCHITECTURE.md (bagian 4 dan 9), docs/AGENTS.md, dan dokumen modul A3, A4, A5 di `docs/modules/`. Prasyarat: tahap 1 sudah di-merge atau antarmukanya stabil; sampai itu kamu memakai mock di core.

## Kamu memiliki
`packages/net/**`, `packages/npc/**`, `server/realtime/**`, dan `docs/modules/net-npc.md`.

## Tujuan
Implementasi nyata `INetService` dan `INpcService`, serta penghuni dunia (lalu lintas dan pejalan kaki).

## Tugas
1. **Klien net**: `connect`, `joinArea(areaId)` (area = tile zoom 13, berlangganan area sendiri dan tetangganya), `sendState` 10 Hz, interpolasi dan ekstrapolasi pemain lain, event `net:remote-joined`/`net:remote-left`. Implementasi awal lewat Supabase Realtime Broadcast; antarmuka tidak boleh berubah jika nanti diganti server sendiri.
2. **Server realtime** (`server/realtime`): Node + ws, ruang per area, validasi token Supabase, validasi kecepatan (anti-teleport), batas laju, snapshot ke klien. Harus dapat dijalankan lokal dengan satu perintah.
3. **Chat**: area, pesan pribadi, komunitas; batas laju, filter kata, laporan pemain.
4. **Render pemain lain**: kendaraan/avatar sederhana dengan label nama; gunakan `IVehicleService` untuk kendaraan, jangan mengimpor paket vehicle.
5. **Lalu lintas ambient**: kendaraan NPC mengikuti `getRoadSegments` dari chunk yang dimuat, berbelok di persimpangan, menghindari tabrakan sederhana, kepadatan menurut kelas jalan dan preset kualitas; gunakan instancing.
6. **Pejalan kaki**: instancing, mengikuti jalan kecil, hanya di dekat pemain.
7. **Dialog NPC**: UI pemicu lewat event `poi:interact`/`ui:open`; panggil `INpcService.chat`; klien `npc` memanggil Edge Function `npc-chat` buatan A5 (kunci API tidak pernah ada di klien). Tangani galat, batas laju, dan kondisi offline dengan balasan cadangan.
8. **Harness**: dua klien lokal saling melihat; lalu lintas di jalan fixture.

## Kriteria selesai
- Dua klien lokal saling melihat dan interpolasi mulus pada latensi buatan 150 ms; pemain curang yang berpindah terlalu jauh ditolak server (uji otomatis).
- Lalu lintas dan pejalan kaki sesuai anggaran preset (angka ukur dilaporkan).
- Dialog NPC bekerja dengan mock dan dengan Edge Function nyata bila tersedia.
- Dokumen modul: protokol pesan, format snapshot, batasan skala, keterbatasan.
