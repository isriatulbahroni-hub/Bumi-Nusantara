# Modul Kendaraan (A4): status sebagian

Tujuan: implementasi nyata `IVehicleService` (mobil dengan fisika, bensin, kamera, kontrol). Lihat docs/status/A4.md untuk apa yang sudah dan belum ada.

## Format `VehicleSpec`
Lihat `src/spec.ts`. Semua nama merek hanya di `displayName`; `id` netral (mis. `premium-chiron`). Chiron adalah merek dagang nyata, nama tampilan bisa diganti di `src/specs.ts` tanpa menyentuh kode lain. `model` berupa `{type:'glb', url}` atau `{type:'procedural', body, color}`. Konsumsi `consumptionL100` diacu pada 90 km/jam dengan gas sekitar 25 persen.

## Konvensi
Heading 0 = utara, searah jarum jam; maju = (sin h, 0, -cos h). Rebase origin: `originShift(prev, next)` dari `ctx.world.origin`.

## Uji
`npx vitest run packages/vehicle` (bensin, transmisi, input, kamera, spec, math).

## Belum ada
Peta node GLB, fisika Rapier, audio, `dev.html`. Keterbatasan lengkap di status A4.
