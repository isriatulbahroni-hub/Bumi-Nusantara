# Bumi Nusantara: Rancangan Game (v0.1)

Draf dari Claude (arsitek) bersama Ron. Butir bertanda **[Keputusan]** adalah keputusan awal yang boleh diubah Ron; setiap perubahan dicatat di bagian Riwayat.

## 1. Visi

Dunia Indonesia 1:1 yang bisa dijelajahi dan dihidupi. Pemain mencari rumah di alamat nyata, berkendara di jalan nyata, dan membangun hidup serta bisnis bersama pemain lain.

## 2. Referensi dan pembeda

Referensi: simulasiindonesia.com (v1.0). Pembacaan di bawah memakai deskripsi meta dan ikon menunya, jadi sebagian adalah perkiraan.

| Aspek | Referensi | Bumi Nusantara |
|---|---|---|
| Dunia | Peta Indonesia asli, Sabang sampai Merauke | Sama, tapi 3D realistis dengan medan nyata dan tol dari ujung ke ujung |
| Rumah | Punya rumah | Setiap bangunan di peta punya alamat; dicari, diklaim, dibeli, disewa |
| Kendaraan | Tidak terlihat dari deskripsi | Mobil dengan fisika, bensin, SPBU, parkir |
| Karier, bisnis, politik | Kerja, bisnis, sampai presiden | Sama, lebih dalam: bisnis punya karyawan, pemilu antar pemain |
| Sosial | Ada menu teman dan multiplayer | Realtime per area, chat, komunitas |
| NPC | Tidak terlihat | Warga NPC berbasis AI |
| Platform | Browser HP | Browser HP/desktop (PWA), kualitas grafis bertingkat |

Menu referensi yang kita adopsi (berdasarkan ikon): profil/KTP, statistik, inventori, rumah, pekerjaan, pendidikan, riset, misi, ranking, politik/presiden, kalender, saham, wahana/hiburan, teman/multiplayer, hadiah harian, toko, pasar, paspor/perjalanan, peta, puzzle, pengaturan, FAQ, balapan.

## 3. Dunia

- **Skala 1:1** **[Keputusan]**. Koordinat nyata, tidak diperkecil.
- **Medan nyata** dari data ketinggian (gunung, lembah, pantai).
- **Jalan** dari data peta: kelas jalan, jumlah lajur, marka, bahu, jembatan, terowongan, lampu jalan.
- **Jalan tol** menerus dari ujung ke ujung (mis. Trans-Jawa, Trans-Sumatra) **[Keputusan]**: lebar lajur default 4,5 m (nyata 3,75 m), minimal 2 lajur per arah, bahu 3 m. Nilai diatur di konstanta `TOLL_LANE_WIDTH_M`.
- **Gerbang tol** sebagai POI: tarif per km sederhana, dibayar dari saldo e-toll pemain.
- **Bangunan** dari footprint nyata, tinggi dari data atau perkiraan; gaya atap dan fasad bervariasi menurut wilayah (rumah genteng, ruko, rumah panggung, gedung bertingkat).
- **Vegetasi** ditebar otomatis menurut tutupan lahan dengan jenis khas wilayah (kelapa, sawit, jati, bambu, mangga, hutan hujan, bakau, sawah).
- **Suasana**: siang-malam, cuaca (cerah, mendung, hujan), kabut, bayangan, lampu malam.
- **Waktu game** **[Keputusan]**: 1 hari game = 60 menit nyata.
- **Perjalanan jauh** **[Keputusan]**: kecepatan mobil realistis, tetapi tersedia mode Perjalanan Cepat di tol (pengali waktu 10x, bensin dan waktu game tetap terhitung) dan fast travel berbayar lewat bandara, stasiun, pelabuhan.

## 4. Rumah dan pencarian alamat

- Setiap bangunan punya ID stabil dan alamat dari data peta (`addr:*`); bila tidak ada, dipakai nama jalan terdekat dengan nomor perkiraan.
- Pemain mengetik alamat atau nama tempat, lalu kamera terbang ke lokasi dan muncul kartu properti (alamat, luas, harga, status).
- Harga **[Keputusan]**: luas footprint x indeks harga wilayah (tabel statis per kota/kecamatan).
- Hak pemilik: menamai, menyewakan, menjual ke pemain lain; dekorasi interior menyusul di milestone lanjut.
- Kepemilikan unik di server (satu bangunan, satu pemilik).

## 5. Kendaraan dan SPBU

- **Mobil premium** memakai model Bugatti Chiron buatan Ron (repo nikora). Nama tampilan disimpan di spesifikasi kendaraan agar mudah diganti jika merek menjadi masalah saat rilis komersial.
- Kendaraan umum untuk dibeli: hatchback, sedan, pickup, motor, angkot, truk (model procedural sederhana; ditambah bertahap).
- Fisika raycast vehicle: suspensi, traksi per permukaan (aspal, tanah, rumput, pasir), rem, transmisi otomatis.
- **Bensin**: kapasitas dan konsumsi per kendaraan. Bensin habis berarti panggil bantuan (berbayar).
- **SPBU**: POI nyata dari data peta. Masuk, pilih jenis BBM (reguler, premium, solar; nama merek tidak dipakai), bayar, isi. Harga per liter tetap per jenis dan bisa diubah admin.
- Parkir di rumah milik pemain atau di tepi jalan.

## 6. Pasar dan tempat lain

POI dari data peta, masing-masing dengan interaksi:

| POI | Interaksi |
|---|---|
| Pasar tradisional | Beli/jual barang, harga berfluktuasi harian |
| Minimarket/toko | Beli kebutuhan (makanan, perlengkapan) |
| SPBU | Isi bensin |
| Bank/ATM | Saldo, transfer, setoran |
| Rumah sakit | Pulihkan kesehatan (berbayar) |
| Sekolah/kampus | Pendidikan yang membuka pekerjaan |
| Kantor/pabrik | Bekerja (shift) |
| Bandara, stasiun, pelabuhan | Fast travel |
| Gerbang tol | Bayar tol |
| Tempat ibadah, taman, resto | Tempat berkumpul, pemulihan stamina, misi |

## 7. Ekonomi dan progres

- Mata uang Rupiah. **Semua transaksi dijalankan dan divalidasi server** (klien tidak dipercaya).
- **Karier**: puluhan profesi bertingkat (ojol sampai direktur). Pendidikan membuka profesi baru.
- **Bisnis**: beli ruko atau lapak, atur stok dan harga, rekrut karyawan (pemain atau NPC).
- **Properti**: beli, sewa, jual.
- **Saham dan pasar**: indeks fiktif dengan pergerakan harian yang dihitung server.
- **Politik** bertahap: RT/kelurahan, kota, provinsi, presiden. Pemilu berkala antar pemain, partai bentukan pemain.
- **Misi dan hadiah harian**, ranking, kalender dengan hari libur nasional dan event daerah.

## 8. Sosial dan multiplayer

- Pemain terlihat satu sama lain di area yang sama; sinkronisasi posisi per area (tile).
- Chat area, pesan pribadi, komunitas.
- Moderasi: batas laju, filter kata, laporan pemain.

## 9. NPC AI

Warga NPC dengan kepribadian dan misi. Dialog lewat AI melalui server (kunci API tidak pernah ada di klien), dengan batas laju, cache, dan moderasi. Lalu lintas dan pejalan kaki ambient mengikuti jaringan jalan.

## 10. Layar dan UI

Mobile-first (layar sentuh), desktop didukung.

- HUD: speedometer, bensin, jam game, uang, minimap, penunjuk tujuan.
- Kontrol sentuh: joystick virtual, pedal gas/rem, tombol kamera dan klakson; keyboard dan gamepad di desktop.
- Menu: profil/KTP, statistik, inventori, properti, pekerjaan, pendidikan, misi, ranking, politik, kalender, saham, toko, teman, peta dan pencarian alamat, pengaturan (kualitas grafis, bahasa), FAQ.
- Bahasa awal: Indonesia (Inggris menyusul).

## 11. Target performa

| Preset | Target | Anggaran |
|---|---|---|
| Rendah | 30 FPS di HP kelas menengah | maks. 400 draw call, 300 ribu segitiga, jarak pandang 3 chunk |
| Sedang | 30-60 FPS | maks. 900 draw call, 1 juta segitiga, 5 chunk |
| Tinggi | 60 FPS desktop | maks. 1500 draw call, 2 juta segitiga, 8 chunk |

Kunci: InstancedMesh untuk pohon dan bangunan serupa, LOD, geometri dibangun di web worker, streaming per chunk.

## 12. Privasi, keamanan, hukum

- Dunia memakai alamat dan bangunan nyata. Hanya data peta publik yang ditampilkan; tidak ada nama atau data penghuni asli. Pemain memberi nama sendiri.
- Disediakan mekanisme laporan dan penyembunyian bangunan (mis. rumah pribadi atau lokasi sensitif). Pipeline punya daftar pengecualian untuk instalasi sensitif (tidak dirender detail).
- Semua ekonomi di server dengan RLS; tidak ada logika uang di klien.
- Atribusi OSM (ODbL), Overture, Copernicus, WorldCover wajib tampil di dalam game.
- Merek dagang nyata (nama SPBU, mobil) dijaga di data konfigurasi agar mudah diganti.

## 13. Di luar cakupan awal

Senjata dan kekerasan eksplisit, uang asli atau kripto nyata, interior rumah, pesawat dan kapal, pernikahan dan keluarga. Dipertimbangkan setelah milestone M4.

## Riwayat keputusan

- v0.1: draf awal.
