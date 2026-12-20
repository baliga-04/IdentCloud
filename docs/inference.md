# Analisis foto

Kirim satu berkas mentah ke `POST /api/analyze` dengan `Content-Type` sesuai isinya. Contoh dari direktori proyek saat aplikasi berjalan:

```sh
curl -H "Content-Type: image/webp" --data-binary "@public/clouds/cumulus.webp" http://127.0.0.1:3210/api/analyze
```

Mode bawaan `AWAN_MODE=local` menggunakan CPU server. Foto dikirim ke server aplikasi, diproses di memori, tanpa arsip foto ataupun layanan inferensi pihak ketiga. Alur ini tidak memerlukan kunci API. `AWAN_MODE=demo` hanya untuk demonstrasi antarmuka. Setelah validasi, mode ini selalu mengembalikan contoh Cumulus yang ditandai sebagai demo. Kegagalan model lokal menghasilkan 503 tanpa beralih otomatis ke demo.

## Batas dan respons

- JPEG, PNG atau WebP statis, maksimal 8 MiB, 96–8192 piksel per sisi dan 25 juta piksel. Tipe media, tanda tangan berkas dan format hasil dekode harus sama. Sharp memutar sesuai orientasi, meratakan transparansi, lalu menghasilkan RGB tanpa metadata.
- Batasi badan permintaan juga di proksi. Setiap proses menerima hingga 60 permintaan per menit dengan dua pekerjaan bersamaan. Untuk beberapa replika tambahkan batas per klien di tepi jaringan. Jangan bergantung pada pembatas proses untuk perlindungan terdistribusi.
- Tetapkan `APP_ORIGIN` sesuai URL publik HTTPS dan teruskan Host aslinya ke aplikasi. Pemeriksaan Origin dan Fetch Metadata membatasi permintaan lintas situs dari browser. API ini terbuka untuk klien tanpa Origin.
- Batas respons 15 detik dan batas dekode Sharp 5 detik. Jika operasi native masih berjalan saat klien putus atau waktu habis, slot tetap terpakai sampai operasi berakhir.
- Respons JSON sukses memuat `mode`, `status`, `message`, dan `alternatives`. Hanya `identified` menyertakan `name`. Status lain meliputi `blurry`, `not_sky`, `uncertain`, `clear` dan `contrail`. Respons kesalahan berisi `error`. Kode 403 menandai asal ditolak, 413 batas ukuran, 415 tipe, 422 isi tidak valid, 429 kapasitas, 503 kegagalan model, dan 504 batas waktu. Respons analisis menggunakan no-store.

## Model dan interpretasi

Mode lokal menggunakan [SigLIP 2 dan pengklasifikasi IdentCloud](model.md). Server memutar, menormalisasi, lalu mereduksi foto menjadi RGB 224 × 224 tanpa EXIF. Warna, kecerahan, variasi dan ketajaman tepi membantu menyaring foto yang sulit dibaca. Penyaring sekarang menerima juga warna hangat saat senja. Bidang biru yang hampir rata dapat menghasilkan status langit cerah. Penyaring bisa keliru pada kabut, laut, dinding, lukisan, dan cahaya yang tidak merata. Model tidak memiliki kelas khusus semua objek di luar langit.

Pengklasifikasi membandingkan sepuluh genus dan jejak kondensasi. Hasil ditahan bila skor pertama di bawah 0,45 atau selisih dua skor tertinggi kurang dari 0,15. Selain hasil utama, paling banyak dua genus dengan skor minimal 0,05 bisa dibandingkan. Kandidat dengan skor di bawah 0,80 diberi keterangan awal. Skor adalah keluaran softmax untuk pemeringkatan, tidak dikalibrasi sebagai peluang benar. Foto yang memuat beberapa awan tidak dipisahkan per objek oleh model lokal.

Untuk pilihan [Roboflow](roboflow.md), permintaan juga memerlukan Origin yang cocok dan header X-IdentCloud-Provider bernilai roboflow. Jangan sertakan header ini tanpa persetujuan untuk foto tersebut. Server memproses foto menjadi JPEG 640 × 640 tanpa metadata sebelum pengiriman. Respons 502 menandakan kegagalan layanan eksternal. Tidak ada pengalihan otomatis dari lokal ke layanan eksternal.

## Mode ketat

Pilih Mode ketat pada pratinjau untuk meminta header X-IdentCloud-Mode bernilai strict pada analisis lokal. Ambang skor utama menjadi 0,80 dan syarat selisih tetap 0,15. Ambang skor 0,80 tidak sama dengan probabilitas 80%. Bila model ragu, buka kandidat untuk membandingkan ciri, atau pilih Kembali ke foto untuk mengubah mode tanpa memilih ulang berkas. Tombol tersebut menghapus persetujuan eksternal dan memulihkan mode lokal biasa.
