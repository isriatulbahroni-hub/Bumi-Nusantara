# G1-A5: Backend dan server dunia bersama

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Landasan server untuk satu dunia bersama: akun, sesi, penyimpanan data pemain, dan fondasi ekonomi, yang bisa dipanggil klien Unreal.

## Tugas
1. Tinjau `supabase/**`, `packages/api/**`, dan `server/**` yang sudah ada. Pertahankan yang masih berguna, jelaskan yang diubah.
2. **Akun dan sesi**: pendaftaran, login, token, pemulihan, satu akun satu karakter atau lebih (usulkan dan jelaskan).
3. **Data pemain**: profil, posisi terakhir, inventaris, uang. Semua perubahan uang lewat **buku besar (ledger)** tidak bisa diubah klien, dengan uji.
4. **Skema dasar properti**: tanah (persil), bangunan, kepemilikan, riwayat. Siapkan agar nanti dipakai fitur beli/jual (gelombang 3). Hubungkan ke ID tempat dari paket data G1-A2.
5. **API untuk klien Unreal**: pilih protokol (HTTPS/JSON atau gRPC; jelaskan), definisikan kontrak di `docs/modules/backend.md` dan ajukan ke `docs/CONTRACT_CHANGES.md` bila menyentuh modul lain.
6. **Server dunia bersama**: rancang bagaimana satu dunia dilayani (pembagian wilayah/sel, siapa yang berwenang atas apa, penyimpanan keadaan dunia). Tulis rancangan dan implementasikan bagian yang bisa diuji tanpa Unreal (misalnya layanan penyimpanan keadaan dan uji beban sederhana).
7. **Keamanan**: aturan akses (RLS), validasi di server, batas laju, tidak ada rahasia di repo (`.env.example` saja).
8. **Uji**: pgTAP/uji integrasi untuk skema dan fungsi; perintah untuk menjalankannya secara lokal tertulis jelas. Nyatakan jujur uji yang belum bisa dijalankan.

## Di luar lingkup
Logika gameplay ekonomi lanjutan (gelombang 3), pemilihan dan jabatan (gelombang 4), simulasi fisika.

## Selesai bila
Skema dan fungsi inti punya uji yang lulus (atau jelas ditandai belum dijalankan beserta alasannya), kontrak API terdokumentasi, rancangan server dunia bersama tertulis.
