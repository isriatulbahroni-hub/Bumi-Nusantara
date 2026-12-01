# G1-A6: Cuaca, waktu, dan bencana

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Modul C++ `BumiWeather`: waktu dunia, siang-malam, cuaca, dan kejadian alam yang mengikuti Indonesia, sama untuk semua pemain di wilayah yang sama.

## Tugas
1. **Waktu dunia**: jam game dan kalender, zona waktu Indonesia (WIB/WITA/WIT), kecepatan waktu yang bisa diatur. Sumber kebenaran ada di server; klien hanya menampilkan. Tulis kontraknya.
2. **Posisi matahari dan bulan** sesuai lintang/bujur dan tanggal, langit dan atmosfer (Sky Atmosphere/volumetric cloud di Unreal), cahaya tropis.
3. **Cuaca**: cerah, berawan, mendung, hujan ringan/lebat, badai petir, kabut. Model musim hujan dan kemarau per wilayah Indonesia (data klimatologi; sebut sumbernya). Transisi halus.
4. **Efek ke dunia**: basah (genangan, jalan licin), suara, dan antarmuka kondisi permukaan untuk `BumiVehicles` dan `BumiWorld` (kontrak: kering/basah/tergenang).
5. **Kejadian alam**: banjir, gempa (guncangan kamera, bangunan rusak ringan, peringatan), angin kencang, mungkin letusan gunung sebagai rancangan. Setiap kejadian punya skema (jenis, wilayah, kekuatan, durasi) yang dipicu server.
6. **Mode data nyata**: rancang penyambungan opsional ke data BMKG (cuaca dan gempa). Karena realistis belum tentu menyenangkan, sediakan juga mode simulasi dan pengaturan frekuensi kejadian. Periksa dan catat syarat penggunaan data BMKG; jangan mengasumsikan.
7. **Logika non-render** (model cuaca, jadwal musim, pemicu kejadian, skema) ditulis sebagai kode murni yang punya uji otomatis.
8. Daftar kebutuhan aset (partikel hujan, suara, tekstur basah, efek).

## Di luar lingkup
Penyiaran kejadian ke pemain lewat jaringan (koordinasi dengan G1-A5 lewat kontrak), dampak ekonomi bencana (gelombang 3 dan seterusnya).

## Selesai bila
Logika dan skema punya uji yang lulus; kontrak dengan server dan modul lain tertulis; kode render ditandai belum dikompilasi bila memang belum; kebutuhan aset terdaftar.
