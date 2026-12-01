# G1-A3: Dunia (klien Unreal)

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Modul C++ `BumiWorld` yang membangun dunia di Unreal dari data peta: medan, jalan, bangunan, vegetasi, dan tempat penting, dengan streaming sehingga dunia besar tidak dimuat sekaligus.

## Tugas
1. Rancang `BumiWorld` memakai **World Partition** (atau pendekatan streaming yang kamu nilai lebih tepat; jelaskan alasannya).
2. **Pemuat data**: baca paket data dari G1-A2 (skema di `docs/modules/data-pipeline.md`; sebelum final, definisikan antarmuka pembaca dan data contoh sendiri) dan ubah menjadi aktor/komponen dunia.
3. **Medan** dari heightmap.
4. **Jalan**: bentuk spline dari garis jalan, lebar dan lajur dari atribut, marka dasar, persimpangan, trotoar. Tulis logika pembangkit geometri yang bisa diuji tanpa editor bila memungkinkan.
5. **Bangunan**: ekstrusi dari jejak denah sesuai tinggi, atap sederhana, variasi berdasarkan fungsi. Rumah di Indonesia punya ciri khas (atap, pagar, warung depan rumah); jadikan parameter variasi.
6. **Tempat penting** (SPBU, Indomaret, Alfamart, rumah sakit, dan seterusnya): aktor penanda dengan tipe, nama, dan titik interaksi, siap diganti aset 3D nanti.
7. **Vegetasi dan tutupan lahan**: sebar pohon, sawah, kebun berdasarkan tutupan lahan. Sawah dan lahan tani disiapkan sebagai jenis lahan yang bisa diolah di gelombang 3.
8. Antarmuka ke modul lain: tanya posisi (ketinggian tanah, jenis permukaan jalan untuk fisika kendaraan, tempat terdekat). Tulis di dokumen modul.
9. Daftar kebutuhan aset (modul bangunan, rambu, tiang listrik, pohon, dan lain-lain) di `docs/modules/world.md`.

## Di luar lingkup
Cuaca (G1-A6), kendaraan, karakter, UI, tampilan interior bangunan.

## Selesai bila
Kode dapat dikompilasi sejauh bisa diverifikasi (nyatakan jujur), logika pembangkit geometri punya uji, antarmuka terdokumentasi, kebutuhan aset terdaftar.
