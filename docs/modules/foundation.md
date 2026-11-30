# Modul Fondasi (A1)

## Tujuan

Menyediakan monorepo, kontrak `@bumi/core`, layanan mock, dan composition root `apps/web` sehingga setiap agen bisa bekerja mandiri dengan mock, lalu mengganti stub dengan modul asli tanpa mengubah antarmuka. Dokumen ini juga memuat langkah deploy `apps/web` ke Vercel.

## Cara menjalankan

```bash
npm install            # sekali; komit package-lock.json yang dihasilkan
npm run dev            # Vite di http://localhost:5173
npm run typecheck      # semua workspace
npm run lint
npm test               # Vitest (unit)
npm run build          # keluaran: apps/web/dist
npm run test:e2e       # Playwright (membangun lalu menjalankan preview di :4173)
```

Pertama kali menjalankan e2e: `npx playwright install chromium`.

## Struktur yang dibuat

- `packages/core`: tipe, konstanta, koordinat, `EventBus`, `GameModule`/`GameContext`, antarmuka layanan, skema chunk v1 + `validateChunk`, `mocks/`, `fixtures/` (3 chunk).
- `packages/{world,vehicle,api,gameplay,ui,map,net,npc}`: stub `createXModule()` (+ `X_MODULE_KIND = 'mock'`), README, satu uji.
- `server/realtime`, `supabase`, `tools/data-pipeline`: hanya README penanda pemilik.
- `apps/web`: composition root (`src/main.ts`), daftar modul (`src/modules.ts`), layar muat (`src/loading.ts`), preset kualitas (`src/quality.ts`), PWA dasar (`public/manifest.webmanifest`, `public/sw.js`).

## Mengganti stub dengan modul asli

Pemilik paket mengubah `X_MODULE_KIND` menjadi `'real'` dan mengimplementasi `createXModule()`. `apps/web/src/modules.ts` tidak perlu diubah; layar muat langsung menampilkan status "asli". Layanan di `GameContext` masih mock semua; A1 menggantinya satu per satu pada Tahap 3.

## API publik `@bumi/core` (ringkas)

- Koordinat: `latLngToMercator`, `mercatorToLatLng`, `mercatorToWorld(origin, m, tinggi?)`, `worldToMercator`, `chunkIdFromMercator`, `chunkOrigin`, `chunkLocalToMercator`, `chunkKey`, `needsRebase`, `rebaseOrigin`, `CHUNK_SIZE_M`.
- Chunk: tipe `ChunkV1`, `validateChunk(unknown)` (tidak melempar; mengembalikan `{ok, chunk}` atau `{ok:false, errors}`), `decodeHeights`, `encodeHeights`.
- Mock: `createMockServices()` mengembalikan `world, vehicle, game, net, npc, geo, api`.
- Fixture: `fixtureChunks` (`chunkTol`, `chunkPermukiman`, `chunkAlam`).

## Deploy `apps/web` ke Vercel

Konfigurasi ada di `vercel.json` di **root repo** (bukan di `apps/web`), karena `apps/web` bergantung pada paket workspace di `packages/*` yang harus ikut ter-install dan ter-build.

| Pengaturan | Nilai (dari `vercel.json`) |
|---|---|
| Framework | Vite |
| Install | `npm ci` bila `package-lock.json` ada, selain itu `npm install` |
| Build command | `npm run build` (menjalankan `vite build` di `apps/web`) |
| Output directory | `apps/web/dist` |
| SPA fallback | semua path tanpa ekstensi, kecuali `/assets/` dan `/chunks/`, di-rewrite ke `/index.html` |

Header cache:

| Path | Cache-Control | Alasan |
|---|---|---|
| `/assets/*` | `public, max-age=31536000, immutable` | nama berkas ber-hash dari Vite (termasuk chunk JS seperti `three-*.js`) |
| `/chunks/*` | `public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800` | chunk dunia tidak ber-hash, jadi tidak boleh `immutable` |
| `/`, `/index.html` | `public, max-age=0, must-revalidate` | selalu mengambil referensi aset terbaru |
| `/sw.js` | `public, max-age=0, must-revalidate` + `Service-Worker-Allowed: /` | pembaruan service worker tidak boleh tertahan cache |
| `/manifest.webmanifest` | `public, max-age=3600` | |
| `/icon.svg` | `public, max-age=86400` | |

Semua path juga mendapat `X-Content-Type-Options: nosniff` dan `Referrer-Policy: strict-origin-when-cross-origin`.

### Langkah

1. **Siapkan repo.** Jalankan `npm install` sekali di mesin lokal dan komit `package-lock.json`. Setelah itu aktifkan `cache: npm` pada langkah `setup-node` di `.github/workflows/ci.yml`.
2. **Uji build lokal.** `npm run build && npm run preview -w @bumi/web`, lalu buka http://localhost:4173 dan pastikan layar muat menampilkan 8 modul berstatus mock.
3. **Impor ke Vercel.** Dashboard Vercel: Add New, Project, pilih repo `Bumi-Nusantara`. Biarkan **Root Directory** kosong (root repo). Jangan menimpa Build Command, Output Directory, atau Install Command di UI; semuanya dibaca dari `vercel.json`. Biarkan "Include source files outside of the Root Directory" pada nilai bawaan.
4. **Variabel lingkungan** (Settings, Environment Variables, untuk Production dan Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_CHUNK_BASE_URL` (isi `/chunks`, atau URL CDN bila chunk disajikan dari luar). Hanya kunci **anon** yang boleh dipakai di klien; jangan pernah memasukkan service-role key atau kunci Claude API ke variabel `VITE_*`, karena nilainya masuk ke bundel yang dilihat publik.
5. **Deploy.** Klik Deploy. Setiap push ke `main` menjadi Production; branch lain dan PR menjadi Preview.
6. **Verifikasi header** setelah deploy:

   ```bash
   curl -sI https://<domain>/ | grep -i cache-control
   curl -sI https://<domain>/assets/<nama-berkas-hash>.js | grep -i cache-control
   curl -sI https://<domain>/sw.js | grep -i -E 'cache-control|service-worker-allowed'
   curl -s -o /dev/null -w '%{http_code}\n' https://<domain>/rute-apa-saja        # harus 200 (SPA fallback)
   curl -s -o /dev/null -w '%{http_code}\n' https://<domain>/assets/tidak-ada.js  # harus 404
   ```
7. **Domain sendiri** (opsional): Settings, Domains, tambahkan domain lalu ikuti instruksi DNS.

Alternatif lewat CLI dari root repo: `npm i -g vercel`, `vercel link`, lalu `vercel --prod`.

### Bila Root Directory diset ke `apps/web`

Pindahkan `vercel.json` ke `apps/web`, ubah `outputDirectory` menjadi `dist` dan `installCommand` menjadi `cd ../.. && npm install`. Opsi ini lebih rapuh pada monorepo; pakai root repo kecuali ada alasan kuat.

## Menyalin aset dari nikora

Sandbox tempat modul ini dibuat tidak punya akses jaringan untuk `git clone`, jadi berkas biner belum tersalin. Jalankan dari mesin lokal (nikora hanya dibaca):

```bash
git clone https://github.com/isriatulbahroni-hub/nikora.git ../nikora
mkdir -p assets/models assets/source
cp ../nikora/game/public/models/mobil-bugatti-chiron.glb assets/models/
cp ../nikora/game/blender/nikora_bugatti_chiron.blend assets/source/
git lfs install        # `.blend` (sekitar 8 MB) diarahkan ke LFS lewat .gitattributes
```

`assets/source/README.md` sudah disalin dari `game/blender/README.md`. GLB (sekitar 3,7 MB) di bawah 5 MB sehingga tidak memakai LFS.

## Detail yang dikunci saat implementasi

Hal-hal yang di ARCHITECTURE.md belum tegas dan kini ditetapkan di `@bumi/core`. Agen lain boleh mengandalkannya; perubahan lewat `docs/CONTRACT_CHANGES.md`.

- `terrain.heights`: Int16 **little-endian**, desimeter, `res*res` nilai, baris dari selatan. Pakai `encodeHeights`/`decodeHeights`.
- Id chunk memakai skema tile XYZ (y dihitung dari utara). `chunkOrigin(id)` mengembalikan sudut **barat daya** dalam Mercator; `chunkLocalToMercator(id, [x, y])` mengubah titik lokal chunk (x timur, y utara).
- `mercatorToWorld(origin, m, tinggi = 0)` mengembalikan `(Mx-Mx0, tinggi, -(My-My0))`. `rebaseOrigin(origin, fokusDunia)` mengembalikan origin baru dan `shift` yang harus ditambahkan ke semua objek dunia; `needsRebase` memakai `FLOATING_ORIGIN_REBASE_M`.
- `ModuleKind` (`'mock' | 'real'`) dan `ModuleDescriptor` ditambahkan di `core` untuk layar muat. Tiap paket mengekspor `X_MODULE_KIND` selain `createXModule()`.
- `validateChunk` memeriksa `terrain.res === TERRAIN_RES`, panjang `heights`, nilai enum, dan jumlah titik minimum (jalan 2, ring 3).
- Jam game pada mock mulai pukul 06.00; 1 hari game = `GAME_DAY_REAL_MINUTES` menit nyata.

## Keterbatasan

- Layar muat dan scene hanya memakai mock; belum ada dunia, kendaraan, atau UI asli.
- Scene sementara (tanah, jalan, kotak) dibuat langsung di `main.ts` dan akan hilang saat modul `world` dan `vehicle` asli masuk.
- Header `/chunks/*` belum menetapkan `Content-Encoding`. Bila chunk disajikan sebagai `.json.gz` apa adanya, pemuatnya (A3) harus mendekompresi sendiri (mis. `DecompressionStream('gzip')`); ini perlu disepakati dengan A2/A3 sebelum chunk nyata dipublikasikan.
- Source map ikut dipublikasikan (`build.sourcemap: true`); ubah ke `false` atau `'hidden'` bila tidak ingin kode sumber terbaca publik.
- Tidak ada CSP; ditambahkan setelah daftar domain Supabase/MapLibre/CDN final.
- Ikon PWA hanya SVG; ikon PNG 192/512 untuk pemasangan di semua perangkat menyusul.
