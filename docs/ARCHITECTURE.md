# Arsitektur Bumi Nusantara (v0.1)

Dokumen ini adalah kontrak teknis. Semua agen mematuhinya. Perubahan hanya lewat docs/CONTRACT_CHANGES.md dan disetujui Arsitek.

## 1. Stack

- Bahasa: TypeScript strict (klien), Python 3.11+ (pipeline data), SQL (Supabase).
- Klien: Vite, Three.js, Rapier (rapier3d-compat, fisika), MapLibre GL JS (peta 2D), Preact (UI), Web Workers.
- Backend: Supabase (Postgres, Auth, Realtime, Edge Functions). Server realtime Node (ws) disiapkan untuk beban yang melampaui Supabase Realtime.
- Uji: Vitest (unit), Playwright (e2e). Gerbang mutu: `typecheck`, `lint`, `test`.
- Distribusi: PWA. Pembungkus Android (Capacitor) menyusul.

## 2. Struktur monorepo (npm workspaces)

```
Bumi-Nusantara/
├── apps/web/               composition root, Vite, PWA (A1)
├── packages/
│   ├── core/               tipe, konstanta, koordinat, event bus, antarmuka layanan, mock (A1)
│   ├── world/              render dunia dari chunk (A3)
│   ├── vehicle/            kendaraan, fisika, kamera, kontrol (A4)
│   ├── api/                klien Supabase yang mengimplementasi IApiClient (A5)
│   ├── gameplay/           jam game, aksi, misi, pekerjaan, properti (A6)
│   ├── ui/                 HUD, menu, kontrol sentuh (A7)
│   ├── map/                peta MapLibre, pencarian alamat (A7)
│   ├── net/                klien multiplayer (A8)
│   └── npc/                lalu lintas, pejalan kaki, dialog NPC (A8)
├── server/realtime/        server WebSocket (A8)
├── supabase/               migrasi, RLS, RPC, edge functions, seed (A5)
├── tools/data-pipeline/    OSM/Overture/DEM menjadi chunk (A2)
├── assets/                 model 3D (GLB), sumber Blender (A1 menyalin; A4 memakai)
├── data/                   keluaran pipeline (di-gitignore)
└── docs/
```

Aturan impor: sebuah paket hanya boleh mengimpor `@bumi/core` dan pustaka luar. Interaksi antar modul hanya lewat antarmuka layanan di `GameContext` dan event bus.

## 3. Sistem koordinat

- Koordinat global: **EPSG:3857 (Web Mercator), meter** **[Keputusan]**. Tile berbatasan sempurna tanpa sambungan. Distorsi jarak di Indonesia kurang dari 2 persen dan diterima.
- Dunia render (Three.js): X timur, Y atas, Z selatan (Z = -utara). Posisi = (Mx - Mx0, tinggi, -(My - My0)).
- **Floating origin**: origin (Mx0, My0) dipindah ke dekat pemain saat jarak melewati 2 km; semua objek digeser bersamaan oleh `core`. Perhitungan global memakai float64, render float32 relatif origin.
- Fungsi di core: `latLngToMercator`, `mercatorToLatLng`, `mercatorToWorld(origin, m)`, `worldToMercator`, `chunkIdFromMercator`, `chunkOrigin(id)`.

## 4. Kontrak di `@bumi/core` (A1 yang menulis, tidak diubah agen lain)

Tipe dasar: `LatLng`, `Mercator`, `Vec3`, `ChunkId {z:15,x,y}`, `BuildingId`, `SurfaceType ('asphalt'|'concrete'|'dirt'|'grass'|'sand'|'water')`.

Konstanta: `CHUNK_ZOOM = 15`, `TERRAIN_RES = 65`, `TOLL_LANE_WIDTH_M = 4.5`, `FLOATING_ORIGIN_REBASE_M = 2000`, `GAME_DAY_REAL_MINUTES = 60`.

Modul game:

```ts
interface GameModule {
  id: string;
  init(ctx: GameContext): Promise<void>;
  update(dt: number): void;     // detik
  dispose(): void;
}
interface GameContext {
  renderer; scene; camera;      // three
  bus: EventBus<GameEvents>;
  config: GameConfig;           // preset kualitas, bahasa, env
  world: IWorldService; vehicle: IVehicleService; game: IGameplayService;
  net: INetService; npc: INpcService; geo: IGeoService; api: IApiClient;
}
```

Layanan (antarmuka; A1 menulis tanda tangan lengkap dan mock):

- `IWorldService`: `origin`, `setFocus(pos)`, `sampleGround(x,z) -> {height,surface}|null`, `getChunkCollisionData(id)`, `getRoadSegments(id)`, `buildingAt(x,z)`, `poisNear(x,z,radius)`, `isChunkLoaded(id)`.
- `IVehicleService`: `spawn(specId, at, heading)`, `enterDriverSeat(h)`, `exit(h)`, `refuel(h, liters)`, `getState(h)`, `despawn(h)`.
- `IGameplayService`: jam game, `getPlayer()`, `interact(poi)`, aksi pekerjaan/properti/belanja (memanggil `api`).
- `INetService`: `connect()`, `joinArea(areaId)`, `sendState(state)`, `onRemote(cb)`, `chat.send/on`.
- `INpcService`: `chat({npcId, message, context}) -> {reply, emotion}` (dijalankan server).
- `IGeoService`: `search(query, limit) -> GeoResult[]`, `reverse(latLng)`.
- `IApiClient`: auth, profil, `spend`, `transfer`, `buyProperty`, `rentProperty`, `refuel`, `workShift`, `getMarketPrices`, `vote`, dan sejenisnya. Semua mengembalikan hasil yang divalidasi server.

Event bertipe (`GameEvents`): `chunk:loaded`, `chunk:unloaded`, `player:moved`, `vehicle:entered`, `vehicle:exited`, `poi:interact`, `time:tick`, `money:changed`, `input:virtual` (dari kontrol sentuh UI ke kendaraan), `ui:open`, `ui:close`, `net:remote-joined`, `net:remote-left`.

`core/mocks` menyediakan implementasi palsu semua layanan sehingga tiap agen dapat bekerja mandiri. `core/fixtures` berisi 3 chunk contoh sesuai skema di bawah.

## 5. Skema chunk v1

Satu chunk = satu tile XYZ zoom 15 (sekitar 1,2 km di khatulistiwa). File: `chunks/{z}/{x}/{y}.json.gz` (statis, disajikan dari penyimpanan objek/CDN). Format biner menyusul lewat field `v`.

Koordinat dalam chunk: meter dari sudut barat daya chunk (x timur, y utara).

```json
{
  "v": 1,
  "id": {"z": 15, "x": 0, "y": 0},
  "terrain": {"res": 65, "minH": 0, "maxH": 0, "heights": "<base64 Int16 desimeter, res*res, baris dari selatan>"},
  "roads": [{"id": "r_..", "cls": "motorway|trunk|primary|secondary|tertiary|residential|service|track|path", "lanes": 2, "oneway": false, "toll": false, "bridge": false, "tunnel": false, "name": "", "pts": [[0,0],[10,5]]}],
  "buildings": [{"id": "b_..", "h": 6.0, "levels": 2, "roof": "gable|hip|flat|none", "use": "house|shop|office|school|worship|industrial|other", "addr": "", "ring": [[0,0],[8,0],[8,8],[0,8]]}],
  "landcover": [{"cls": "forest|shrub|grass|crop|paddy|oilpalm|water|urban|bare|mangrove", "ring": [[0,0]]}],
  "pois": [{"id": "p_..", "kind": "spbu|pasar|toko|bank|rs|sekolah|kampus|kantor|bandara|stasiun|pelabuhan|gerbang_tol|ibadah|taman|resto|lainnya", "name": "", "x": 0, "y": 0}]
}
```

Pohon tidak disimpan: ditebar di klien dari `landcover` memakai seed deterministik (hash `ChunkId` + indeks) agar sama untuk semua pemain.

## 6. Pipeline data (A2)

Sumber (periksa lisensi): OpenStreetMap (jalan, POI, alamat; ODbL), Overture Maps (bangunan, tempat; ID stabil GERS), Copernicus DEM GLO-30 (ketinggian), ESA WorldCover (tutupan lahan). Keluaran: chunk z15 sesuai skema, indeks pencarian alamat/POI untuk Postgres, dan basemap PMTiles untuk peta 2D. Area pilot **[Keputusan]**: koridor Tol Jagorawi (Jakarta-Bogor), karena memuat tol, permukiman, pasar, dan SPBU. Perluasan: Jawa lalu seluruh Indonesia.

## 7. Render dunia (A3)

Streaming chunk di sekitar fokus (radius menurut preset). Geometri dibangun di Web Worker. Medan dari `heights` dengan LOD. Jalan sebagai pita mesh dengan marka; tol memakai `TOLL_LANE_WIDTH_M`. Bangunan diekstrusi dengan variasi atap dan material PBR menurut hash ID dan wilayah. Vegetasi InstancedMesh. Langit, matahari, kabut, lampu malam mengikuti jam game. Anggaran performa di docs/DESIGN.md bagian 11.

## 8. Backend (A5)

Tabel utama (semua dengan RLS): `players`, `wallets`, `transactions`, `vehicles_owned`, `properties` (building_id unik, owner_id), `listings`, `businesses`, `employees`, `inventory_items`, `jobs_catalog`, `player_jobs`, `education`, `missions`, `elections`, `parties`, `votes`, `market_prices`, `geo_index` (pg_trgm), `reports`.

Prinsip: uang dan kepemilikan hanya berubah lewat RPC/Edge Function di server dengan transaksi atomik dan catatan audit; klien tidak punya hak tulis langsung. Edge Function `npc-chat` memanggil Claude API dengan kunci di secret server, batas laju per pemain, dan cache. Model dikonfigurasi lewat variabel lingkungan.

## 9. Multiplayer (A8)

Area = tile zoom 13. Pemain berlangganan area sendiri dan tetangganya. Klien mengirim posisi 10 Hz, menerima snapshot, dan menginterpolasi. Server memvalidasi kecepatan (anti-teleport). Chat dengan batas laju dan filter. Implementasi awal memakai Supabase Realtime Broadcast; jika kapasitas kurang, beralih ke `server/realtime` tanpa mengubah `INetService`.

## 10. Keamanan

Kunci rahasia hanya di secret server dan `.env` lokal (hanya `.env.example` yang dikomit). Klien tidak dipercaya untuk uang, kepemilikan, atau posisi. Masukan pemain (nama, chat) disaring dan dibatasi.

## 11. Pengujian

Setiap paket punya uji unit dan harness mandiri `dev.html` yang memakai mock dari core. Uji e2e Playwright di apps/web setelah integrasi.
