# Maison POS

Versi pilot untuk satu outlet Maison. Paket ini berisi aplikasi kasir Android, portal web untuk crew dan admin, serta server yang dapat dijalankan lokal untuk demo atau di-host sebagai portal HTTPS. Data demo dan data outlet dipisahkan.

## Coba versi demo

1. Ekstrak arsip dan buka Terminal di folder `maison-app`.
2. Jalankan `npm run demo` dengan Node.js 22 atau lebih baru. Demo lokal memakai SQLite bawaan Node.js. Paket npm diperlukan untuk deployment Vercel.
3. Buka [demo lokal](http://127.0.0.1:4173). Pilih **Owner**, **Admin Operasional**, **Kasir**, **Inventori**, atau **Crew** untuk langsung masuk. Tekan **Ganti akun** untuk mencoba peran lain. Jika ingin masuk manual, akun demonya adalah `admin`, `operasional`, `kasir`, `stok`, dan `crew`, dengan kata sandi demo `MaisonDemo2026`.
4. Buka menu Kasir, buka laci, masukkan minuman, makanan, dan pizza, lalu kirim pesanan. Lihat antrean printer, bayar menggunakan dua metode, dan periksa laporan. Kamera bisa diuji dari akun `crew` pada hari saat data demo dibuat.

Data demo tersimpan di `data/demo.sqlite`. Gunakan `MAISON_DATA` dengan jalur yang berbeda jika ingin menjalankan demo baru dan menyimpan sesi sebelumnya. Demo hanya untuk data contoh.

## Hak akses

| Akun | Akses |
| --- | --- |
| Owner | Lihat ringkasan, laporan, pesanan dan pembayaran, reservasi, stok, absensi dan foto, akun, serta log audit seluruh outlet. Filter tanggal membuka riwayat lama. Akun Owner memiliki akses baca saja. |
| Admin Operasional | Kelola akun staf dan peran, kasir, produk, harga, diskon, stok, jadwal, koreksi absensi, persetujuan lembur, printer, dan laporan. Dapat melihat foto absensi dan log audit. |
| Kasir | Alur kasir, pesanan, reservasi, DP, pembayaran, pembatalan, refund, pengeluaran dan tutup laci, serta tiket. Menu **Laporan Kasir** membuka kembali sesi laci yang dibuka akun ini dan sudah ditutup, termasuk rincian pengeluaran. |
| Inventori | Stok produk dan pergerakan stok. |
| Crew | Jam kerja dan absensi akun sendiri. |

Notifikasi operasional tersedia bagi Owner dan Admin Operasional. Buat akun Admin Operasional dan Owner dengan dua kata sandi berbeda sewaktu mengaktifkan tablet utama. Saat memperbarui tablet lama yang belum pernah memiliki Admin Operasional, Owner dapat memverifikasi aktivasi satu kali dari tablet utama. Sesudah aktivasi, pekerjaan harian dilakukan dari akun Admin Operasional. Akun demo tidak dibuat dalam data outlet.

## Identitas Maison

Logo yang tampil memakai gambar profil publik [Instagram Maison De L’Union](https://www.instagram.com/maisondelunion/?hl=en). Palet merah tua, krem hangat, dan tipografi serif mengikuti karakter visual dari [post pengumuman](https://www.instagram.com/p/Dhh1H9wtTix/?hl=en) dan [post pasta](https://www.instagram.com/p/DghprYxI9ZU/?hl=en&img_index=1). Foto postingan digunakan sebagai referensi visual dan tidak dimasukkan ke aplikasi.

## Pasang APK pilot

1. Pasang APK yang sama pada kedua tablet. Instalasi baru membuka pemilih akun demo. Untuk memasang kasir outlet, pilih **Keluar dari mode demo** pada layar masuk. Pada tablet pertama, pilih **Tablet utama** melalui **Atur koneksi tablet** lalu isi dua kata sandi berbeda untuk Owner dan Admin Operasional saat aktivasi. Data demo pada APK disimpan terpisah dari data kasir outlet.
2. Pada tablet kedua, pilih **Tablet kedua** dan masukkan alamat IP yang terlihat di pengaturan Maison pada tablet utama. Kedua tablet harus berada pada Wi-Fi outlet yang sama dan bisa saling mengakses. Reservasi alamat IP tablet utama pada router agar alamatnya konsisten. Jangan membuka port kasir lokal ke internet.
3. Masuk sebagai Admin Operasional untuk membuat akun staf dan masukkan katalog aktual, varian, harga, diskon, serta stok awal. Data contoh demo tidak ikut ke APK yang baru diaktifkan.
4. Pasangkan empat printer OIware X58V melalui Bluetooth pada tablet utama. Di Maison, buka **Pengaturan → Perangkat → Atur tujuan printer**. Cocokkan alamat Bluetooth masing-masing dengan label lokasi **Kasir**, **Bar**, **CO**, dan **Pizza Maker**. Gunakan printer dengan sambungan serial Bluetooth. Jalur ini masih perlu diuji pada unit asli.
5. Pertahankan aplikasi Maison aktif dan akun kasir masuk pada tablet utama selama operasional. Tablet ini melayani koneksi dari tablet kedua dan antrean printer. Setelah tablet utama restart, buka kembali Maison. Tampilan **Data dikirim** berarti data sudah diserahkan ke sambungan Bluetooth. Jika status cetak meragukan, cek kertas di printer. Pilih **Tandai tercetak** jika hasilnya sudah keluar, atau **Cetak ulang** jika belum. Salinan yang masih menunggu perlu diselesaikan sebelum membuat salinan berikutnya.
6. Jika internet putus tetapi Wi-Fi outlet masih menyala, kedua tablet tetap memakai catatan lokal yang sama. Jika Wi-Fi outlet mati total, tablet utama bisa menyelesaikan transaksi dan mencetak ke printer Bluetooth yang tersedia. Tablet kedua bisa menyimpan beberapa draft lokal dan melanjutkannya setelah tersambung kembali. Pembayaran QRIS atau debit baru dicatat setelah diverifikasi pada sarana pembayaran yang dipakai.

Portal berada di internet, tetapi pengiriman dari tablet kedua ke tablet utama menggunakan jaringan lokal. Gunakan jaringan internal outlet dengan akses terbatas. Lakukan pengujian pada posisi pemasangan aktual sebelum menjadikannya sistem kasir utama.

## Portal crew dan sinkronisasi

- Portal web menyediakan selfie dari kamera HP, jadwal bulanan, permintaan pertukaran shift, persetujuan lembur, notifikasi di dalam aplikasi, dan laporan kasir yang sudah tersinkron. Akses kamera pada HP membutuhkan portal HTTPS. Admin mengelola jadwal dan koreksi di portal saat outlet memakai mode sinkronisasi.
- Pasang Node.js 22 atau lebih baru pada host yang akan menjalankan portal. Simpan `MAISON_DATA` di penyimpanan persisten, lalu jalankan `node server.cjs --cloud` di belakang reverse proxy HTTPS. Proses mendengarkan pada `127.0.0.1:4173` secara default. Ubah `MAISON_PORT` jika perlu. Set `MAISON_SYNC_KEY` dengan rahasia unik minimal 24 karakter pada lingkungan server. Di tablet utama masukkan alamat HTTPS portal dan kunci yang sama pada **Atur koneksi tablet**. Jangan bagikan kunci kepada crew.
- Akun dibuat dari tablet utama. Sinkronisasi membawa akun, produk, stok, transaksi kasir, dan laporan ke portal. Jadwal dan foto yang dibuat di portal tetap tersimpan di portal. Satu tablet utama menjadi sumber data kasir untuk outlet ini. Simpan cadangan data outlet dan portal sebelum migrasi perangkat.
- Gunakan satu minggu uji coba foto sebelum menonaktifkan mesin sidik jari. Foto hanya diperlihatkan kepada Owner dan Admin Operasional. Tentukan masa simpan foto dan prosedur penghapusan sebelum pemakaian penuh. Pengingat absensi tampil di dalam aplikasi. Pilot belum mengirim push saat portal tertutup.
- Portal bisa di-host di Vercel dengan langkah di bawah. Penyiapan perangkat dan uji fisik dilakukan sebelum mulai dipakai outlet.

## Hosting di Vercel

Vercel menyediakan portal online untuk absensi HP, pengelolaan jadwal, dan laporan. Tablet utama tetap menangani POS, stok, dan printer di outlet. Prototype daring juga tersedia sebagai mode terpisah dengan data contoh. Pada Vercel, akun, foto, dan catatan portal tersimpan di PostgreSQL. Instalasi lokal tetap memakai SQLite, dan APK tetap menyimpan data kasir di perangkat.

1. Push commit terbaru ke branch `main`. Di halaman **New Project**, pertahankan **Root Directory** sebagai `./`, pilih **Other** pada **Application Preset**, dan biarkan **Build and Output Settings** mengikuti `vercel.json`. Build menerbitkan folder `dist` dan handler `api/maison.mjs`.
2. Hubungkan database PostgreSQL seperti **Neon** melalui Vercel Marketplace. Pastikan `DATABASE_URL` tersedia untuk environment **Production**. Jika proyek Vercel belum ada saat memasang integrasi, deploy awal untuk membuat proyek, hubungkan database, lalu redeploy. Jika sudah memiliki Neon, URL koneksi pooled bisa dimasukkan langsung melalui **Environment Variables**.
3. Pilih mode memakai `MAISON_VERCEL_MODE`. Untuk prototype dengan akun contoh, masukkan `demo` dan gunakan database demo. Untuk pemakaian Maison, masukkan `portal` dan isi `MAISON_SYNC_KEY` dengan nilai acak minimal 24 karakter. `openssl rand -hex 32` dapat membuat nilai tersebut di Terminal. Simpan koneksi database dan kunci sebagai variabel lingkungan Vercel. Masukkan nilai kunci yang sama pada **Atur koneksi tablet** di tablet utama bersama URL Production HTTPS. Mode portal menunggu sinkronisasi pertama dari tablet utama untuk menerima akun, menu, transaksi, dan stok asli.
4. Tekan **Deploy** atau **Redeploy** setelah variabel tersimpan. Buka URL Production yang diberikan Vercel. Tambahkan akun crew di tablet utama dan periksa login, selfie, serta laporan dari portal setelah sinkronisasi. Gunakan APK v0.1.5 atau yang lebih baru untuk mengirim snapshot besar dalam potongan.

Mode demo menggunakan tombol masuk dengan akun contoh. Pisahkan dari database operasional sebelum membagikan URL. Vercel membatasi paket Hobby untuk penggunaan personal atau nonkomersial. Gunakan paket yang mendukung penggunaan komersial untuk operasional Maison. [Aturan paket Hobby](https://vercel.com/legal/terms) · [Hubungkan PostgreSQL di Vercel](https://vercel.com/docs/marketplace-storage) · [Pengaturan build](https://vercel.com/docs/builds/configure-a-build)

Jika Vercel menolak commit karena identitas author, gunakan email Git yang terhubung dengan akun GitHub dan Vercel kamu. [Panduan Git author Vercel](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)

## Pengujian dan penanganan gangguan

| Perintah | Pemeriksaan |
| --- | --- |
| `npm test` | 18 skenario aturan bisnis dan hak akses. Termasuk stok terakhir, bentrokan draft, laci, refund, pembayaran berulang, antrean cetak, absensi, dan sinkronisasi. |
| `npm run test:workflow` | Menjalankan server lokal dengan database SQLite sementara. Menguji dari input admin sampai laporan Owner, lalu membaca laporan lagi setelah server restart. |
| `npm run test:vercel` | Menguji mode demo dan portal lewat PostgreSQL. Jalankan dengan `MAISON_TEST_DATABASE_URL` yang menunjuk ke database uji. |
| `npm run test:browser` | Menguji alur yang sama lewat layar browser dengan akun terpisah. Butuh Google Chrome. Set `MAISON_CHROME` bila lokasi binarinya berbeda. Opsional, isi `MAISON_SCREENSHOT` dengan jalur untuk menyimpan bukti laporan. |

- Saat pesanan dikirim, stok produk ditahan untuk pesanan itu. Pembayaran mengurangi stok fisik dan pembatalan melepas tahanan. Stok yang masih ditahan terlihat di Inventori. Jika stok fisik perlu dikoreksi, selesaikan atau batalkan pesanan yang menahan stok sebelum mencatat stok keluar.
- Saat transaksi baru atau pengeluaran masuk di sela penghitungan laci, sistem meminta kasir membuka ulang layar tutup laci lalu mencocokkan uang aktual. Pengiriman ulang pembayaran atau penutupan yang sama menggunakan identitas tindakan yang sama sehingga tidak menggandakan struk atau pencatatan uang.
- Setelah pengembalian, pilihan pengembalian stok hanya mengembalikan jumlah yang benar-benar dikurangi saat penjualan. Status dan salinan cetakan yang bermasalah ditinjau dari **Antrean cetak**.
- Uji kasus dan browser membantu mencegah regresi. APK belum diuji langsung pada tablet, jangkauan Bluetooth ke empat printer, kondisi Wi-Fi di Maison, atau pembayaran melalui perangkat QRIS/EDC di outlet. Lakukan satu shift uji dengan perangkat nyata sebelum cutover.
- Tiga referensi Luna yang menyusul adalah nota pelanggan, struk tutup kasir, dan contoh diskon. Format dan opsi diskon masih memakai pengaturan generik.

## Unggah ke GitHub

Buat repositori **Private** yang kosong tanpa menambahkan README, lisensi, atau `.gitignore` dari situs GitHub. Kode sumber sudah memuat README dan `.gitignore`. Untuk paket Git bundle yang disiapkan bersama pilot, kloning bundle dahulu, lalu ubah `origin` agar menunjuk ke repositori baru.

```sh
git clone /jalur/Maison-POS-github.bundle maison-pos
cd maison-pos
git remote set-url origin https://github.com/USERNAME/maison-pos.git
git push -u origin main
```

Basis data outlet, file kredensial, kunci APK, dan hasil build lokal dikecualikan dari Git. [Panduan resmi GitHub untuk mengunggah kode lokal](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github).

## Bangun APK dari kode sumber

Siapkan Android SDK Platform 34, Build Tools 36.0.0 dan JDK 17. Set `ANDROID_SDK_ROOT` dan `JAVA_HOME` bila letaknya berbeda. Pada macOS, jalankan `./android/build.sh`. Hasil default ada di `.android-build/Maison-POS.apk`. Skrip membuat sertifikat pilot lokal.
