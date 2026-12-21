# IdentCloud — Identifikasi Jenis dan Tipe Awan

Aplikasi berbahasa Indonesia untuk mempelajari 10 genus awan. Versi ini dibangun ulang dari instruksi dan laporan sesi “web awan” dengan ilustrasi asli sesi itu. Model lokal memakai [SigLIP 2](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX) dan pengklasifikasi IdentCloud yang dilatih dengan foto Howard-Cloud-X dan CCSN. Next.js, TypeScript dan Tailwind CSS menjalankan antarmuka. Sharp dan ONNX Runtime memproses foto di CPU server. Tidak diperlukan API berbayar, GPU, Python atau akun layanan untuk menjalankan aplikasi.

## Situs publik dan penerbitan otomatis

[IdentCloud](https://identcloud.my.id/) menggunakan Cloudflare Workers. Setiap push ke `main` di [baliga-04/IdentCloud](https://github.com/baliga-04/IdentCloud) memicu Workers Builds. Cloudflare menjalankan `npm run build` dengan `WORKERS_CI=1`. Konfigurasi lokal terbaru memasangkan aset `dist` dengan [Worker cuaca](worker.ts). [GitHub Actions](.github/workflows/pages.yml) hanya menguji kode dan memeriksa hasil build. Penerbitan tidak memerlukan token Cloudflare di GitHub.

Versi Cloudflare memakai React dan ONNX Runtime Web. Browser menganalisis foto tanpa mengunggahnya. Pengunduhan model dan runtime sekitar 110 MB dimulai setelah memilih **Analisis foto** untuk gambar yang lolos pemeriksaan awal. Browser dapat menyimpan berkas model dalam cache. Perangkat memerlukan memori untuk memuat model dan menjalankan WebAssembly. Roboflow dan API unggah foto hanya tersedia di versi Next.js.

Untuk meniru proses produksi di komputer sendiri, jalankan `npm ci`, `npm run build:worker`, lalu `npm run test:pages` di komputer dengan Chrome. Tanpa `WORKERS_CI=1`, perintah `npm run build` menyiapkan server Next.js lokal. Lihat [panduan penerbitan](docs/deploy.md) serta [hasil uji](docs/verification.md).

## Mengamati langit

- **[Identifikasi Langsung](docs/live.md)** memakai kamera, lokasi baru dan waktu foto. Bidik ke atas dan gunakan panduan sudut opsional atau pilih arah secara manual. Foto diproses di perangkat. Server meminta prakiraan GFS melalui Open-Meteo untuk titik yang dibulatkan. Fitur ini terpisah dari **Unggah foto** dan **Buka kamera**. Kedua tombol lama tetap dapat digunakan tanpa lokasi.
- **Bandingkan awan** membuka dua contoh katalog lengkap dengan ciri visual dan pembesaran. Buka dari hasil analisis untuk menyertakan foto atau potongan yang sama. Pengguna dapat mengganti kedua pilihan atau memilih **Belum yakin**.
- **Pilih area** memusatkan analisis pada satu bagian foto. Seret bingkai dan sudut kanan bawah atau gunakan tombol panah, Shift + panah dan pengaturan piksel. Ukuran terkecil 96 × 96 piksel. Analisis foto utuh lebih dahulu untuk bisa meninjau kembali hasilnya tanpa menjalankan ulang model.
- **Multi-awan** membagi foto menjadi dua hingga empat bingkai sesuai dimensi foto. Sesuaikan bingkai sebelum menjalankan analisis berurutan. Hasil berlaku untuk setiap potongan. Batas awan dan jumlah genus sebenarnya tidak diketahui.
- **Jurnal awan** menyimpan hasil awal, waktu, catatan, koreksi, serta lokasi dan foto kecil opsional. Maksimal 100 catatan atau 2,4 juta karakter JSON per peramban dan situs. Gunakan **Ekspor JSON** sebelum membersihkan data situs. File jurnal pribadi memuat seluruh data yang disimpan.
- **Buka peta** tersedia jika koordinat terisi. Tautan ke [Peta Cuaca Indonesia](https://baliga-04.github.io/website/) menyertakan koordinat, waktu UTC dan pilihan awan, hujan atau angin di fragmen URL. Peta memilih waktu model terdekat dan memberi tahu pengguna jika jam pengamatan di luar rentang.
- **Koreksi sukarela** menghasilkan berkas terpisah yang berisi perkiraan dan label koreksi. Foto kecil perlu persetujuan satu per satu. Berkas tetap di perangkat dan tidak otomatis digunakan untuk melatih model.
- **Mode offline** di versi Cloudflare menyimpan aplikasi, foto latihan dan model setelah pengguna meminta unduhan. Ukuran ditampilkan sebelum unduhan. Tunggu status **Siap digunakan offline**. Pengguna dapat membatalkan, memperbarui, atau menghapus paket tanpa menghapus jurnal. Peramban dapat mengosongkan cache ketika ruang penyimpanan terbatas. Peta cuaca membutuhkan koneksi internet.
- **Kuis awan** mengacak lima pertanyaan dari 20 foto beserta petunjuk, pembahasan dan ulasan jawaban. Memulai kuis dari pembanding menyertakan kedua genus pilihan. Atribusi ada di [kredit foto](public/credits.txt).

## Mencoba aplikasi Next.js

Buka [IdentCloud lokal](http://127.0.0.1:3210/) saat server berjalan. Pilih **Unggah foto**, seret satu foto ke area langit atau pilih **Buka kamera**. Foto tetap di peramban sampai Anda menekan **Analisis foto**. Untuk mencoba tanpa foto sendiri, buka kartu **Cumulus** di katalog, pilih **Coba foto ini**, lalu **Analisis foto**.

Gunakan foto JPG, PNG atau WebP statis hingga 8 MiB, maksimal 25 megapiksel dan 96–8192 piksel per sisi. Foto siang hari yang didominasi langit paling sesuai. Aplikasi tidak menyimpan foto. Mode bawaan menganalisis foto di server aplikasi. Pilihan [Roboflow](docs/roboflow.md) hanya muncul saat kunci server dikonfigurasi dan membutuhkan persetujuan per foto. Saat diterbitkan, foto melewati proksi layanan menuju server aplikasi.

**Batas hasil.** Bandingkan ciri yang disebutkan dengan foto. Model dapat keliru, terutama saat beberapa genus muncul bersamaan. Teks ciri merupakan panduan berdasarkan katalog. Model tidak mengukur ketinggian, menentukan spesies, atau menerbitkan peringatan cuaca. Gunakan [BMKG](https://www.bmkg.go.id/) untuk informasi cuaca resmi.

## Menjalankan di Windows

Folder kerja yang telah diuji sudah berisi dependensi dan build lokal. Jika server berhenti, klik dua kali **Mulai-IdentCloud.cmd** dan biarkan jendelanya terbuka. Hentikan dengan Ctrl+C. Jika port 3210 telah digunakan oleh IdentCloud, cukup buka alamat lokal di atas.

Untuk instalasi baru, ekstrak ZIP ke jalur pendek, misalnya `C:\Proyek\awan`. Gunakan Node.js 24 LTS x64 dengan npm atau versi yang kompatibel mulai 22.18. Instalasi bersih memerlukan internet untuk dependensi. Buka PowerShell di folder yang berisi `package.json`. Peluncur Windows juga menjalankan langkah berikut jika dependensi atau build belum ada.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start -- -p 3210
```

Server hanya mendengarkan antarmuka loopback. Kamera membutuhkan izin saat tombol kamera dipilih dan konteks aman seperti localhost atau HTTPS. Di Linux gunakan `npm` sebagai pengganti `npm.cmd`. Untuk pengembangan, hentikan server produksi di folder yang sama lalu jalankan `npm.cmd run dev` dan buka http://127.0.0.1:3000. Setelah mengubah kode, ulangi build sebelum menjalankan versi produksi.

## Konfigurasi dan rilis

Untuk penggunaan lokal biasa tidak perlu membuat berkas konfigurasi. Salin [.env.example](.env.example) ke `.env.local` hanya untuk mengubah konfigurasi. Mode `local` memakai ONNX. Biarkan `ROBOFLOW_API_KEY` kosong untuk tetap memakai proses lokal saja. Mode `demo` secara eksplisit menampilkan hasil contoh tetap. Kosongkan `APP_ORIGIN` untuk pengujian lokal. Untuk layanan publik isi origin HTTPS yang sebenarnya dan mulai ulang proses.

- [Analisis, kontrak API dan batasan](docs/inference.md) serta [cara membuat ulang model](docs/model.md).
- [Panduan desain](docs/design.md), [kredit foto](public/credits.txt), dan [lisensi model](public/apache-2.0.txt).
- [Keamanan](docs/security.md) dan [hasil pengujian](docs/verification.md).
- [Panduan rilis Cloudflare Workers](docs/deploy.md) juga mencakup pilihan menjalankan server Next.js terpisah melalui Docker dan Nginx.

## Menguji ulang

Dari folder proyek yang sudah terinstal, gunakan Chrome lokal untuk Playwright. Jalankan perintah ini dengan server produksi aktif pada port 3210 dan konfigurasi lokal bawaan. Jika menjalankan pengujian di komputer lain, pastikan model dan daftar foto ikut disalin.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd audit
npx.cmd tsx --test tests/security.http.ts
npm.cmd run e2e
node scripts/check-catalog.mjs
```

Simulasi kamera tidak memakai kamera pribadi. Uji HTTP hanya diarahkan ke loopback. Jalankan pemeriksaan secara berurutan agar batas penggunaan tidak mengganggu pengujian.


## Pilihan analisis

Untuk foto sendiri, pilih **Unggah foto** lalu **Analisis foto**. Centang **Mode ketat** jika Anda lebih mengutamakan sedikit kesalahan daripada banyak jawaban. Mode ini menahan sebagian besar prediksi pada evaluasi lokal. Ketuk kandidat untuk membandingkan ciri. Pilih **Kembali ke foto** untuk mengulangi analisis pada berkas yang sama. Baca [hasil pengukuran](docs/verification.md) untuk jumlah jawaban yang benar dan proporsi foto yang mendapat prediksi.

Untuk mengulang dua pengujian Chrome dengan gambar dari luar katalog, isi variabel IDENTCLOUD_TEST_DIR dengan jalur absolut menuju folder test dari Howard-Cloud-X sebelum menjalankan npm run e2e. Tanpa variabel tersebut dua pengujian dilewati. Skrip pembentukan fitur dan pelatihan tersedia dalam folder scripts. Roboflow nonaktif secara bawaan.
