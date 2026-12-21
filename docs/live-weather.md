# Pemeriksaan cuaca Identifikasi Langsung

Saat pengguna menekan **Analisis foto**, peramban memeriksa foto di perangkat. Jika ada kandidat, peramban meminta prakiraan melalui `POST /api/live-weather`. Next.js dan Cloudflare Worker menggunakan [handler yang sama](../lib/live-weather.ts). Versi statis tanpa Worker tetap dapat menilai foto saat API tidak tersedia. Jalur galeri dan tombol **Buka kamera** lama tidak memanggil endpoint ini.

## Pemilihan sumber

- **[NOAA GFS Global melalui Open-Meteo](https://open-meteo.com/en/docs/gfs-api)** menyediakan prakiraan per jam untuk titik lintang dan bujur di seluruh dunia. Aplikasi menggunakan pilihan model eksplisit `gfs_global` dengan `cell_selection=nearest`. Resolusi nominal GFS permukaan 0,11° atau sekitar 13 km. Beberapa variabel model, termasuk bidang tekanan, memakai grid 0,25°. Jarak dan luas yang diwakili sel bergantung pada lokasi. Resolusi ini tidak menjamin kondisi tepat di atas kamera.
- **[Prakiraan BMKG](https://www.bmkg.go.id/data/prakiraan-cuaca)** tersedia per kode administrasi desa atau kelurahan. Menggunakannya perlu pemetaan titik ke wilayah yang benar. Parameter yang dipublikasikan tidak mencakup rincian tutupan tiga lapisan yang dipakai di sini.
- **[Himawari-9 IR Enhanced dari BMKG](https://www.bmkg.go.id/cuaca/satelit/himawari-ir-enhanced)** menggambarkan estimasi suhu puncak awan dari radiasi inframerah. Aplikasi belum menggunakan citra ini. Halaman visual tersebut tidak memberikan sampel numerik titik terverifikasi beserta waktu dan ketidakpastiannya untuk adapter ini. Satelit melihat permukaan paling atas yang terdeteksi, sedangkan kamera melihat dari bawah. Satu nilai suhu tidak cukup untuk memastikan genus.

Endpoint hanya mengembalikan **prakiraan model**. Saat ini tidak ada observasi stasiun, pengukuran tinggi awan, estimasi satelit, ataupun verifikasi genus dari BMKG. Kecocokan lapisan cuaca mendukung konteks visual secara terbatas. Lihat [definisi variabel Open-Meteo](https://open-meteo.com/en/docs). Tutupan total, rendah, menengah dan tinggi adalah persentase area model pada jam berlaku. Ketiga lapisan bisa tumpang tindih. Presipitasi merupakan akumulasi model dalam milimeter selama satu jam yang berakhir pada jam berlaku. `is_day` menunjukkan kondisi siang menurut penyedia pada jam dan titik grid tersebut.

## Kontrak dan waktu

Kirim JSON `{capturedAt, fix: {latitude, longitude, accuracy, timestamp}}`. Koordinat dibulatkan ke 0,1° di peramban. Akurasi lokasi dalam meter dibulatkan ke atas. Server hanya meneruskan koordinat yang sudah dibulatkan dan parameter prakiraan tetap ke `https://api.open-meteo.com/v1/forecast`. Akurasi, waktu foto dan waktu lokasi tidak diteruskan. Tidak ada foto, alamat IP pengguna atau pengenal akun di payload prakiraan.

Semua timestamp dalam kontrak IdentCloud menggunakan milidetik sejak epoch Unix. Kolom sumber `hourly.time` memakai detik UTC. `receivedAt` menunjukkan waktu server menerima permintaan setelah analisis visual. `fetchedAt` menunjukkan saat respons prakiraan selesai dibaca. `validAt` menunjukkan jam berlaku terdekat ke waktu foto. Jika dua jam sama dekat, pilih jam yang lebih awal. Waktu berlaku dapat berada sesudah waktu foto dan aplikasi menandainya. Respons sumber ini tidak memuat waktu inisialisasi model. Umur siklus GFS aktual tidak dapat dipastikan dari tiga timestamp tersebut. Jam perangkat, kamera dan lokasi peramban bisa dimanipulasi.

Batas berikut adalah keputusan operasional. Ubah [konfigurasi bersama](../lib/live-contract.ts) lalu bangun ulang kedua target.

| Kontrol | Nilai dan tindakan |
| --- | --- |
| Lokasi | Maksimal 1.000 m dan selisih waktu lokasi terhadap foto maksimal 60 detik. Tampilkan peringatan saat ketelitian melebihi 250 m. |
| Foto | Maksimal 15 menit pada saat permintaan, termasuk upaya ulang. Tolak foto atau lokasi lebih dari 60 detik di masa depan menurut jam server. |
| Prakiraan | Minta 2 jam sebelumnya dan 3 jam mulai jam kini. Tolak selisih lebih dari 35 menit terhadap foto dan beri peringatan sejak 20 menit. Tolak jarak lebih dari 30 km dari titik yang dibulatkan ke grid sumber. Jarak dihitung dengan rumus haversine. |
| Kualitas | Periksa tanggal UTC per jam, koordinat grid, panjang deret, satuan, angka hingga, tutupan 0–100%, presipitasi nonnegatif dan status siang 0 atau 1. Nilai kosong tidak dianggap nol. |
| Batas waktu | 6 detik di server termasuk menerima badan permintaan dan membaca respons. Peramban menyediakan 8 detik termasuk perjalanan jaringan. |
| Privasi | Maksimal 512 byte JSON masuk dan 16 KiB JSON dari penyedia. Wajib berasal dari situs yang sama. HTTPS untuk publik, HTTP terbatas ke loopback saat pengembangan. Tujuan tetap tanpa pengalihan. Semua respons handler memakai `private, no-store`. |

Memori instans menampung paling banyak 128 entri prakiraan pada kunci titik yang dibulatkan dan jam berlaku. Masa pakai 5 menit. Entri kedaluwarsa dibuang saat permintaan valid berikutnya. Waktu permintaan dan peringatan akurasi dihitung ulang untuk tiap pengguna. Kesalahan tidak disimpan. Handler membatasi satu instans ke 60 permintaan per menit, 6 proses serentak dan 5.000 panggilan penyedia per 24 jam. Beberapa replika, pergantian proses dan isolat Worker memiliki penghitung masing-masing. Pasang kuota terpusat untuk trafik publik besar.

Respons 422 menandakan waktu, lokasi, atau prakiraan tidak sesuai. Respons 429 menandakan batas pemakaian. Respons 502 atau 504 menandakan layanan gagal atau tenggat habis. Pengguna tetap menerima hasil foto berlabel dan dapat mengulang pemeriksaan cuaca selagi foto memenuhi batas waktu. Tidak ada penggantian otomatis dengan lokasi IP atau data contoh.

## Konfigurasi dan pengujian

API terbuka digunakan untuk proyek edukasi **nonkomersial** sesuai [ketentuan Open-Meteo](https://open-meteo.com/en/terms). Atribusi NOAA GFS dan tautan Open-Meteo tersedia pada hasil. Pantau gabungan seluruh instans agar tetap di bawah batas penyedia, termasuk 600 panggilan per menit, 5.000 per jam, 10.000 per hari dan 300.000 per bulan. Untuk penggunaan komersial, siapkan langganan dan adapter server khusus sebelum penerbitan. Adapter saat ini tidak memiliki kunci, mode berbayar atau URL yang dapat diganti pengguna.

Jalankan `npm run dev` untuk Next.js di loopback. Untuk Next.js publik, isi `APP_ORIGIN` dengan asal HTTPS terverifikasi dan teruskan header Host melalui proksi. Pada Worker, origin berasal dari URL permintaan. Tidak diperlukan token cuaca untuk pengujian. Jalankan `node --import tsx --test tests/live-weather.test.ts` untuk lima pengujian dengan data sintetis terpisah dari aplikasi.

Uji integrasi langsung pada 21 Desember 2026 memanggil handler POST Next.js dengan titik contoh di Lampung. Server menerima permintaan pukul 10.16.39 WIB dan selesai membaca data pada 10.16.40 WIB. Respons HTTP 200 memuat prakiraan berlaku 10.00 WIB dengan jarak grid 7,8 km dari titik contoh. Uji ini memverifikasi koneksi dan waktu berlaku data dari Open-Meteo. Uji ini tidak mengukur akurasi klasifikasi atau menjamin ketersediaan layanan pada waktu lain.
