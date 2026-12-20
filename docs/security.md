# Keamanan dan privasi IdentCloud

Pemeriksaan lokal pada 20 Desember 2026 mencakup kode aplikasi, dependensi npm dan server produksi lokal. Tidak ada temuan berisiko tinggi yang diketahui masih terbuka dalam cakupan itu. Pemeriksaan ini tidak mencakup penyedia hosting atau konfigurasi domain publik.

## Temuan dan perbaikan

| Area | Hasil pemeriksaan |
|---|---|
| Dependensi | Audit awal menemukan `adm-zip` rentan dalam rantai instalasi ONNX Runtime. Proyek menggunakan `onnxruntime-node` 1.31.1 dengan lockfile baru. Audit ulang seluruh paket npm melaporkan nol kerentanan yang dikenal. |
| Skrip dan pembingkaian | HTML dirender dinamis dengan nonce acak per respons. CSP produksi membatasi eksekusi skrip dengan nonce dan `strict-dynamic`. Uji HTTP memeriksa dua muatan halaman dan seluruh tag skrip. `frame-ancestors 'none'` serta `X-Frame-Options: DENY` menolak pembingkaian. |
| Kamera dan lokasi | Kebijakan izin membatasi kamera dan geolokasi ke situs sendiri serta menonaktifkan mikrofon. Pengguna perlu memilih Buka kamera atau Gunakan lokasi saat ini untuk memulai permintaan. Kamera berhenti saat panel ditutup atau tab disembunyikan. |
| Unggahan dan data | API Next.js memeriksa tipe, tanda tangan berkas dan hasil dekode. Model hanya menerima piksel RGB. Foto asli beserta EXIF bisa mencapai server Next.js sebelum normalisasi. Server tidak menyimpan foto atau hasil. Versi statis di Cloudflare menjalankan analisis di perangkat. |
| Jurnal | Hasil yang disimpan pengguna berada di localStorage untuk situs dan profil peramban tersebut. Pengguna lain dengan akses ke profil yang sama bisa melihatnya. Foto kecil opsional dibuat melalui canvas. Lokasi dan waktu diteruskan ke situs peta melalui fragmen URL jika pengguna membuka tautan peta. |
| Ekspor | Jurnal pribadi mencakup data lengkap. Ekspor koreksi mengecualikan waktu, catatan, lokasi dan identitas entri. Hanya foto yang dicentang ikut dalam ekspor koreksi. Isi foto dapat memperlihatkan lokasi. |
| Mode offline | Paket menyimpan aset publik dan model di Cache Storage. Berkas divalidasi berdasarkan daftar jalur, ukuran dan SHA-256 sebelum pergantian paket aktif. Cache paket terpisah dari jurnal. |
| Akses dan injeksi | Tidak ada akun atau arsip foto di server. React merender teks. Nama berkas pengguna tidak membentuk jalur server. API tidak menerima URL sumber dan pengoptimal gambar jarak jauh dimatikan. |
| Asal dan cache | API memeriksa Host, Origin bila tersedia, serta Fetch Metadata. Respons tidak memberi izin CORS. Pengujian lokal membuktikan penolakan asal silang dan respons kesalahan tanpa cache. HTML dan respons analisis menggunakan `private, no-store`. |
| Rahasia | Tinjauan manual dan pencarian pola kunci umum pada sumber tidak menemukan kredensial. Mode lokal berjalan tanpa token layanan. Pencarian pola tidak menjamin semua bentuk rahasia dapat dikenali. |

## Batas perlindungan dan syarat rilis publik

- API bersifat publik. Klien langsung dapat mengirim permintaan tanpa Origin. Batas per proses 60 permintaan per menit dan dua pekerjaan aktif bisa habis untuk seluruh pengguna. Atur batas per klien di proksi atau Cloudflare, serta batas badan 8 MiB dan waktu unggah. Pastikan proksi hanya mempercayai alamat klien dari jaringan tepercaya. Batasi sumber daya proses dan pantau respons 429, 503, serta 504.
- Operasi native yang masih berjalan bisa menahan slot setelah tenggat respons. Pantau memori dan siapkan pemulihan proses. Gunakan akun layanan tanpa hak administratif. Lindungi berkas model dari penulisan.
- Atur `APP_ORIGIN` ke asal HTTPS publik, pertahankan Host yang sesuai, batasi akses langsung ke server asal dan jangan membuka server pengembangan ke internet. Aktifkan HSTS di lapisan HTTPS sesudah rantai sertifikat, pengalihan dan operasi situs terverifikasi.
- Nonaktifkan cache HTML dan API, transformasi skrip oleh CDN, perekaman isi permintaan dan penyimpanan sementara badan unggahan ke disk di lapisan proksi. Tinjau kebijakan retensi penyedia. Periksa ulang CSP di domain publik. CSS sebaris diizinkan untuk kompatibilitas tampilan. Hanya mode pengembangan yang melonggarkan eksekusi skrip untuk alat pengembang.

## Verifikasi ulang

Dari direktori proyek, jalankan `npm audit` dan `npm test`. Untuk pemeriksaan HTTP, jalankan `npm run build` lalu `npm start -- -p 3210` dengan pengaturan lokal bawaan. Pada terminal kedua, jalankan `npx tsx --test tests/security.http.ts`. Uji ini hanya menghubungi loopback dan memeriksa kebijakan skrip, header, kode 403 serta 415. Kedua uji HTTP lulus pada server produksi lokal.

Rujukan implementasi mencakup [panduan CSP Next.js](https://nextjs.org/docs/app/guides/content-security-policy) dan [pedoman unggah berkas OWASP](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

## Pilihan eksternal

Server menolak pilihan Roboflow tanpa kunci dan Origin yang sesuai. Peramban memerlukan persetujuan per foto. Hanya JPEG hasil normalisasi tanpa metadata diteruskan melalui HTTPS ke alamat yang ditetapkan dalam kode. Batas respons 256 KiB dan tenggat 10 detik berlaku untuk layanan ini. Header pilihan pengguna dan pemeriksaan asal tidak mengautentikasi pengguna. Biarkan layanan eksternal nonaktif pada akses publik tanpa autentikasi dan pengendalian biaya. Tidak ada permintaan langsung ke Roboflow dalam pengujian.
