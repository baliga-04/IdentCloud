# Identifikasi Langsung

## Cara mencoba

1. Buka beranda. Pilih **Identifikasi Langsung** di bawah foto langit. **Unggah foto** dan **Buka kamera** tetap menjalankan alur lama tanpa pemeriksaan cuaca atau izin lokasi.
2. Baca penjelasan lalu izinkan kamera dan lokasi. Arahkan bagian tengah bingkai ke awan di atas kepala. Hindari matahari langsung. Opsi **Aktifkan panduan sudut** meminta akses sensor bila diperlukan. Opsi ini tidak wajib.
3. Tekan **Ambil foto**. Kamera berhenti sesudah pemotretan. Peramban meminta lokasi baru. Jika sensor tidak tersedia, pilih **Arah bidik** pada pratinjau. Biarkan **Tidak tahu** jika ragu. Pilih **Ambil ulang** untuk mengganti foto.
4. Tekan **Analisis foto**. Pada penggunaan pertama peramban mungkin perlu mengunduh sekitar 110 MB aset model. Nama awan dan keyakinan visual hanya muncul sesudah proses pemeriksaan selesai. Foto yang kurang layak dapat ditolak sebelum permintaan cuaca dilakukan.
5. Baca dugaan visual, alternatif, ciri dan penjelasan cuaca secara terpisah. Buka **Rincian prakiraan** untuk melihat lapisan awan, presipitasi, waktu dan jarak grid. Jika penyedia gagal, **Coba periksa lagi** mengulangi permintaan tanpa menghitung ulang prediksi foto. Setelah 15 menit, ambil foto baru.

## Arah pandang dan jarak

Posisi perangkat adalah lokasi pengamat. Satu foto tanpa ketinggian atau pengukuran pembanding tidak menentukan jarak absolut awan. Untuk bagian awan yang tepat di tengah foto, pendekatan bidang datar memberi jarak mendatar `d = h / tan(e)` dengan `h` berupa tinggi relatif terhadap kamera dan `e` elevasi di atas cakrawala. Awan berbeda bisa memenuhi garis pandang yang sama.

| Elevasi kamera | Jika tinggi 1 km | Jika tinggi 10 km | Keputusan |
| --- | ---: | ---: | --- |
| 20° | 2,7 km | 27,5 km | Beri konteks sekitar pemotret saja |
| 45° | 1 km | 10 km | Beri konteks sekitar pemotret saja |
| 70° | 0,36 km | 3,64 km | Boleh menilai kecocokan jika pemeriksaan lain lolos |
| 90° | 0 km | 0 km | Arah mata angin tidak terdefinisi |

Angka pada tabel adalah contoh geometri untuk sumbu lensa. Aplikasi tidak mengukur `h`, tidak menggeser koordinat ke lokasi awan rekaan dan tidak menganggap seluruh bidang foto berada pada satu titik. Batas 70° merupakan keputusan konservatif untuk membatasi pergeseran mendatar relatif terhadap grid. Ini belum dikalibrasi dengan pengamatan lapangan. Bahkan di atas kepala, grid, pembulatan lokasi, bidang pandang lebar dan gerak awan bisa menyebabkan ketidakcocokan.

- [Perhitungan arah](../lib/live-direction.ts) memakai arah sumbu kamera belakang menurut [W3C, lampiran A.1](https://www.w3.org/TR/orientation-event/#worked-example). Lensa harus dikenali sebagai `environment`. Peramban dapat [meminta izin sensor melalui tindakan pengguna](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static).
- Aplikasi hanya memakai bacaan yang diterima dalam 2 detik sebelum pemotretan. Kompas memerlukan orientasi absolut dan proyeksi horizontal yang cukup. Arah mata angin disembunyikan pada elevasi absolut 85° atau lebih. Galat sensor dan gangguan magnetik tetap mungkin terjadi.
- Jika tidak ada sensor yang sesuai, pengguna dapat menyatakan sudut secara manual. Bidikan miring, dekat cakrawala atau tak diketahui selalu menghasilkan **Belum dapat memvalidasi**, sekalipun prakiraan di lokasi pengguna kebetulan mendukung kandidat. Dugaan visual tidak diubah.
- Kamera virtual, jam perangkat, arah pilihan pengguna dan koordinat dapat dimanipulasi. Waktu server merekam penerimaan permintaan cuaca. Fitur ini tidak membuktikan lokasi atau waktu foto.

## Arsitektur dan privasi

[LiveView](../components/LiveView.tsx) mengambil gambar kamera dengan `getUserMedia`. Peramban membuat JPEG dari kanvas dengan sisi terpendek minimal 224 piksel, sisi terpanjang maksimal 1.920 piksel, maksimal 3.686.400 piksel dan 6 MiB. Lokasi dan jam tidak dibaca dari EXIF. [Pengendali analisis](../lib/live-client.ts) menjalankan [analisis visual](live-science.md) di peramban, baik melalui Next.js maupun Worker. Tidak ada panggilan ke Roboflow pada jalur ini. Objek foto, prediksi awal, arah dan lokasi lengkap hanya berada dalam memori panel. Menutup panel menghentikan kamera, melepaskan URL foto dan membatalkan permintaan yang sedang berjalan.

Hanya titik yang dibulatkan ke 0,1°, akurasi dalam meter, waktu lokasi dan waktu foto yang dikirim dalam isi POST ke `/api/live-weather`. Pembulatan tetap mengungkap perkiraan wilayah. [Server](../lib/live-weather.ts) mengambil prakiraan GFS dengan titik bulat dan parameter tetap. Tidak ada inferensi di penyedia cuaca. Lihat [kontrak, parameter, perbandingan sumber dan batas kuota](live-weather.md), [kebijakan privasi dan pengujian](security-live.md), serta [aturan pemeriksaan silang](live-science.md).

Batas kualitas dan waktu dapat diubah di [live-contract.ts](../lib/live-contract.ts) sebelum build. Pembacaan lokasi meminta `maximumAge: 0`, akurasi tinggi dan tenggat 12 detik. Akurasi harus positif dan maksimal 1.000 m. Selisih antara waktu lokasi dan waktu foto maksimal 60 detik. Ambil foto baru bila jendela ini telah terlewati. Proses visual menggunakan sinyal pembatalan setelah 180 detik. Komputasi WASM yang sedang berjalan dapat selesai lebih dahulu sebelum pembatalan diproses. Tenggat cuaca 6 detik di server dan 8 detik di peramban.

## Menjalankan dan menguji di Windows

Gunakan Node.js sesuai `package.json`, npm dan Chrome. Jalankan `npm.cmd ci` pada salinan baru. Tidak perlu token cuaca untuk pemakaian pendidikan nonkomersial. Lihat [.env.example](../.env.example) dan [ketentuan Open-Meteo](https://open-meteo.com/en/terms). Untuk penggunaan komersial, siapkan layanan dan lisensi yang sesuai terlebih dahulu.

```powershell
npm.cmd run build:server
npm.cmd run start -- -p 3210
```

Buka [Next.js lokal](http://127.0.0.1:3210/). Untuk simulasi Worker dengan aset produksi, jalankan dari akar repo di terminal tersendiri.

```powershell
npm.cmd run build:worker
npx.cmd wrangler dev --local --ip 127.0.0.1 --port 8787
```

Buka [Worker lokal](http://127.0.0.1:8787/). Akses publik membutuhkan HTTPS. HTTP loopback hanya berlaku pada perangkat yang menjalankan server. Alamat IP laptop melalui HTTP di ponsel tidak menyediakan konteks aman. Penerbitan belum dilakukan. Konfigurasi Worker menggunakan [rute khusus API](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/), [batas bersama per lokasi Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) dan penolakan pengalihan. Batas bukan kuota global. Pantau trafik gabungan dan persiapkan pembatasan terpusat sebelum penggunaan berskala besar.

Jalankan pengujian dari terminal terpisah. Untuk pengujian foto Howard opsional pada Next.js, arahkan `IDENTCLOUD_TEST_DIR` ke folder uji yang berisi subfolder Cirrus dan Cumulonimbus.

```powershell
npm.cmd test
npm.cmd run test:pages
# Memerlukan server Next.js lokal di port 3210
node --import tsx --test tests/security.http.ts
# Uji opt-in dengan Open-Meteo sungguhan dan posisi serta video sintetis
$env:LIVE_WEATHER_TEST = "1"
npm.cmd run e2e
$env:PAGES_TEST_URL = "http://127.0.0.1:8787"
npm.cmd run test:pages -- -g "koneksi GFS"
Remove-Item Env:LIVE_WEATHER_TEST, Env:PAGES_TEST_URL
```

Pengujian biasa memisahkan data sintetis dari layanan produksi. Nilai `1` membatasi uji koneksi ke loopback. Untuk verifikasi setelah rilis, ikuti [prosedur produksi](deploy.md). Hasil dan keterbatasan tercatat di [laporan pengujian](verification.md).
