# Hasil pemeriksaan IdentCloud

## Identifikasi Langsung · 21 Desember 2026 · lokal

Versi ini diuji pada Windows dan Chrome. Tidak ada publikasi ke Cloudflare atau push ke GitHub. [Panduan menjalankan ulang](live.md) menjelaskan konfigurasi, sensor dan batas sumber.

| Pemeriksaan | Hasil |
| --- | --- |
| Build Worker dan Next.js | Keduanya berhasil. ESLint dan TypeScript lulus. Peringatan bundler Vite tentang arahan `use client` tidak menghentikan build. |
| Unit dan integrasi lokal | 51 dari 51 lulus. Termasuk inferensi ONNX, pembatalan, kualitas foto, beberapa kandidat, penolakan waktu dan jarak grid, satuan, ketiga status pemeriksaan silang, pembatasan dan cache. |
| HTTP Next.js | 2 dari 2 lulus untuk nonce, kebijakan peramban dan respons privat. |
| Chrome versi Next.js | 24 dari 24 lulus, termasuk dua sampel Howard-Cloud-X dan satu pemeriksaan koneksi GFS asli. Galeri menahan jawaban untuk contoh Cirrus dan mengenali contoh Cumulonimbus. |
| Chrome versi statis | 21 dari 21 lulus. Termasuk pembaruan paket offline gagal dan berhasil, jurnal, unggah galeri, analisis area dan alur langsung. |
| Chrome Worker lokal dengan Wrangler | 20 skenario standar lulus. Simulasi pergantian paket dinonaktifkan oleh konfigurasi saat memakai URL khusus dan lulus pada server statis di atas. Satu pemeriksaan koneksi GFS asli terpisah juga lulus. |

Pengujian menggabungkan kamera video sintetis dari kanvas, titik contoh Lampung, izin simulasi, data cuaca berlabel dan model ONNX sebenarnya. Chrome menunggu respons cuaca sebelum menunjukkan kandidat. Ketika penyedia gagal, hasil diberi label berbasis foto dan permintaan ulang tidak mengirim gambar. Bidikan ke cakrawala tidak mendapat dukungan meski kondisi lapisan cocok. Sensor simulasi 45° ke utara menampilkan contoh geometri dan dibersihkan saat memotret ulang. Pemeriksaan dialog dengan axe lulus. Uji tata letak pada 12 lebar layar dari 320 hingga 1.366 piksel tidak menemukan luapan horizontal.

Pada pengujian dengan **prakiraan sungguhan**, browser menerima HTTP 200 melalui Worker lokal pukul 10.24.18 WIB dan melalui Next.js pukul 10.24.37 WIB menurut kolom waktu pengambilan server. Keduanya memperoleh waktu berlaku GFS pukul 10.00 WIB. Posisi dan kamera tetap sintetis. Jam tersebut tidak membuktikan waktu inisialisasi GFS. Pengujian memeriksa koneksi dan metadata. Belum ada pengukuran akurasi gabungan terhadap label ahli atau pengujian kamera dan kompas ponsel fisik.

Perbaikan selama uji meliputi penyediaan model WASM pada Next.js, nama tombol yang dibaca teknologi bantu, pemisahan pesan dialog dari pengumuman navigasi Next.js di tes dan flag kompatibilitas Worker untuk menolak pengalihan eksternal. Lihat [keamanan](security-live.md), [sumber cuaca](live-weather.md) dan [batas ilmiah](live-science.md).

## Pengamatan, latihan dan mode offline · 21 Desember 2026

Di Windows, `npm run build:worker` lulus lint, TypeScript, 33 tes dan pembuatan aset. `npm run test:pages` lulus 16 skenario di Chrome lokal. Paket offline berisi aplikasi, model, katalog dan 10 foto tambahan untuk latihan. Ukuran build lokal sekitar 111,5 MB.

- Pembanding diuji dari katalog dan dari hasil model. Kuis menguji lima soal, petunjuk, koreksi, skor dan pengulangan.
- Analisis ONNX di Chrome memproses foto Cirrus, potongan tunggal dan empat area, termasuk pergantian orientasi, pengaturan bingkai dengan papan ketik, mode ketat dan kembali ke hasil foto utuh.
- Jurnal diuji dengan lokasi simulasi di Lampung, koordinat salah, perubahan catatan, koreksi ganda, ekspor dengan atau tanpa foto terpilih dan penghapusan. URL peta diperiksa untuk ketiga lapisan cuaca. Uji terpisah pada situs peta publik mencakup Lampung, Jayapura, London, waktu di luar rentang dan tautan salah.
- Chrome membuka ulang halaman, katalog dan analisis tanpa jaringan. Pengujian lokal juga mencakup pembatalan, kerusakan data, penghapusan paket dan pemulihan versi lama setelah pembaruan gagal.
- Build Next.js dan 18 skenario Chrome lulus dengan kamera sintetis dan dua foto uji independen Howard-Cloud-X. Server menahan hasil pada sampel Cirrus dan mengenali sampel Cumulonimbus. Pengujian ini memeriksa alur aplikasi. Dua contoh belum cukup untuk mengukur akurasi model.

## Pemeriksaan sebelumnya

20 Desember 2026 · Windows x64 · Node.js 26.3.0 · Next.js 16.5.3 · ONNX Runtime 1.31.1

## Uji unggahan Cloudflare Pages di Chrome lokal

Versi statis memproses foto melalui Canvas dan ONNX Runtime Web. Uji menggunakan pemilih berkas, mode biasa dan 49 gambar Howard-Cloud-X dari bagian uji setelah penyaringan data. Hasil dapat berbeda dari Sharp di server karena proses penskalaan piksel di browser.

| Label sumber | Benar | Salah | Belum meyakinkan |
| --- | ---: | ---: | ---: |
| Cirrus | 14 | 1 Cirrostratus | 10 |
| Cumulonimbus | 17 | 2 Cumulus | 5 |

Model memberikan 34 jawaban tunggal dari 49 unggahan. Sebanyak 31 jawaban cocok. Sampel ini hanya mencakup dua jenis awan. Ini belum mengukur presisi sepuluh genus di browser maupun hasil pada foto pribadi pengguna.

## Pengukuran klasifikasi di server

Kepala klasifikasi dilatih menggunakan 2.757 foto. Set terpisah berisi 706 gambar termasuk 39 jejak kondensasi. Tabel ini hanya menghitung 667 foto dengan label salah satu dari 10 genus. Setiap foto dinilai terhadap satu label sumber. Presisi di sini adalah jumlah prediksi genus yang benar dibagi seluruh prediksi genus yang diberikan, digabung lintas kelas. Cakupan adalah proporsi gambar yang mendapat satu prediksi. Hasil ragu, langit cerah, jejak pesawat, atau foto ditolak mengurangi cakupan.

| Data dan pengaturan | Benar / prediksi genus | Presisi | Cakupan |
| --- | ---: | ---: | ---: |
| Howard, Genera lama | 61 / 191 | 31,9% | 191 / 241 |
| Howard, IdentCloud biasa | 80 / 141 | 56,7% | 141 / 241 |
| Howard, IdentCloud ketat | 25 / 27 | 92,6% | 27 / 241 |
| CCSN, IdentCloud biasa | 140 / 214 | 65,4% | 214 / 426 |
| CCSN, IdentCloud ketat | 31 / 37 | 83,8% | 37 / 426 |
| Gabungan biasa | 220 / 355 | 62,0% | 53,2% |
| Gabungan ketat | 56 / 64 | 87,5% | 9,6% |

Jika harus memilih satu kelas untuk semua gambar tanpa penyaring atau ambang, kandidat pertama model baru cocok pada 343 dari 667 foto (51,4%). Label masuk dua peringkat teratas pada 473 dari 667 foto. **Tidak ada bukti akurasi umum di atas 80%.** Mode ketat menahan jawaban untuk 603 dari 667 foto, termasuk beberapa genus tanpa prediksi sama sekali. Hanya 64 prediksi memenuhi syarat. Pengujian belum mengukur kesalahan ketika gambar tidak memuat awan.

### Dua kasus yang dilaporkan

Pada 25 foto Howard berlabel Cirrus, aplikasi lama memberikan genus yang benar 4 kali dan aplikasi baru 15 kali dalam mode biasa. Pada 24 foto Cumulonimbus, jumlahnya naik dari 5 menjadi 17. Angka ini menghitung prediksi yang cocok pada seluruh contoh genus tersebut, termasuk foto dengan hasil ditahan dalam penyebut. Foto pembanding belum tentu sama dengan foto pengguna.

Dalam pengujian unggah Chrome, satu foto Cumulonimbus berwarna jingga saat senja yang semula ditolak kini dikenali sebagai Cumulonimbus. Pada satu foto berlabel Cirrus dari pesawat, hasil awal Altostratus berubah menjadi belum meyakinkan. Dari 10 foto katalog, 5 dikenali sesuai label dan 5 ditahan. Katalog tidak dipakai untuk melatih bobot.

### Metode

Skrip train.py menghitung prediksi dari fitur gambar uji. Skrip scenes.ts menjalankan pemeriksaan gambar aktual pada berkas dataset. Skrip measure.py menggabungkan hasil dan aturan keputusan. Angka model lama berasal dari pemrosesan berkas Howard melalui fungsi lokal lama. Uji HTTP dan antarmuka menggunakan sampel terpisah, bukan seluruh dataset. Rincian pemisahan dan keterbatasan ada pada [catatan pelatihan](model.md).

## Pemeriksaan aplikasi

Build Webpack produksi, ESLint dan TypeScript berhasil. Audit npm saat pengujian tidak melaporkan kerentanan yang dikenal. Pengujian otomatis mencakup validasi berkas, penghapusan metadata, batas penggunaan, respons privat, CSP, kamera simulasi, penolakan izin, pemulihan koneksi, fokus keyboard, menu ponsel, kredit foto, filter, unggah, seret, ganti foto, mode ketat dan perbandingan kandidat.

Pengujian Chrome mencakup pemeriksaan axe terpilih dan lebar 320, 390, 600, 768, 1024 dan 1440 piksel. Kamera fisik, pengujian dengan kunci Roboflow asli, audit aksesibilitas menyeluruh, Docker dan HTTPS publik belum dijalankan. Roboflow diuji dengan simulasi. Metrik deteksi dari penerbit layanan tersebut tidak dipakai sebagai hasil pengujian IdentCloud.

Putaran akhir lulus 39 dari 39 pengujian otomatis. Rinciannya 19 uji aplikasi dan adaptor, 2 uji HTTP produksi lokal serta 18 skenario Playwright di Chrome. Lulus alur unggah menunjukkan foto diproses dan hasil tampil, bukan jaminan bahwa genus selalu benar.
