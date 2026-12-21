# Keamanan Identifikasi Langsung

Pemeriksaan ini mencakup kontrol aplikasi, kebijakan peramban, penyimpanan offline dan regresi jalur galeri. Pengujian dilakukan secara lokal dengan berkas contoh dan penyedia Roboflow tiruan. Konfigurasi akun Cloudflare, retensi penyedia dan perangkat fisik memerlukan pemeriksaan tersendiri.

## Temuan dan perubahan

| Area | Tindakan dan batas |
| --- | --- |
| Akses perangkat | Pertahankan `camera=(self), microphone=(), geolocation=(self)` pada Next.js dan aset Cloudflare. Pengguna tetap harus memberikan izin. Gunakan HTTPS untuk akses publik. |
| Inferensi kamera | CSP Next.js sebelumnya membatasi kompilasi model WASM. Tambahkan [izin khusus WebAssembly](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src#unsafe_webassembly_execution) dan pertahankan nonce per respons serta larangan evaluasi string JavaScript pada produksi. |
| Pengiriman data | Pada aset Cloudflare, tambahkan [form-action](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/form-action) untuk membatasi tujuan formulir ke situs sendiri. Batasi koneksi ke asal yang sama dan larang pemuatan bingkai. Gunakan teks React dan URL sumber tepercaya untuk menampilkan data penyedia. |
| Cache privat | Aturan Next.js untuk `/api/:path*` sudah memakai `private, no-store`. Paket offline hanya menerima aset publik. Uji regresi memeriksa bahwa service worker melewatkan GET dan POST untuk kedua API. [Aturan aset Cloudflare](https://developers.cloudflare.com/workers/static-assets/headers/) tidak meliputi respons buatan Worker. Kirim header privasi dari handler API termasuk pada kesalahan. |
| Log uji | Hapus nama berkas dari keluaran uji foto independen. Nama berkas dapat memuat identitas atau lokasi. Pakai data sintetis untuk pengujian kamera dan lokasi. |

## Batas data

- Ambil lokasi baru untuk foto langsung. Jam perangkat, koordinat dan kamera virtual dapat dimanipulasi. Waktu penerimaan di server menunjukkan kapan permintaan diterima dan tidak menjamin kapan atau di mana foto dibuat. Hindari penggunaan hasil sebagai bukti kehadiran.
- Pisahkan hasil privat dari paket offline, jurnal, analitik dan log. Hindari URL berisi koordinat presisi. Gunakan POST dengan isi JSON terbatas, periksa asal, batasi frekuensi, validasi koordinat serta waktu, dan tentukan tujuan penyedia di server. Konfigurasikan proksi agar tidak merekam badan permintaan atau respons. Batas satu proses tidak menjadi kuota global.
- Alur galeri tetap terpisah. Versi statis menganalisis di peramban. API Next.js memeriksa jenis berkas, tanda tangan dan dekode, batas 8 MiB, 25 megapiksel dan sisi 96–8192 piksel. Hanya RGB hasil normalisasi masuk ke model. Roboflow merupakan pilihan server berizin, dengan tujuan tetap dan tanpa pengalihan. Lihat [keamanan galeri dan jurnal](security.md).

## Verifikasi

Jalankan dari akar proyek.

```sh
node --import tsx --test tests/security.test.ts tests/backend.test.ts tests/offline.test.ts tests/roboflow.test.ts tests/provider.test.ts
```

Seluruh 21 uji terarah lulus pada pemeriksaan ini. Cakupannya meliputi CSP Next.js, izin, cache offline, dekode foto, pembatasan penggunaan API galeri, asal permintaan dan sanitasi kesalahan penyedia. Uji ini tidak menghubungi layanan cuaca. Pemeriksaan integrasi berikutnya meliputi header aset, kegagalan penyedia, respons sukses privat, penolakan arah yang tak sesuai dan regresi galeri. Lihat [hasil uji](verification.md) dan [batas endpoint cuaca](live-weather.md).
