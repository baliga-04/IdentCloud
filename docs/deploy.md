# Publikasi IdentCloud melalui Cloudflare

## Cloudflare Pages dengan analisis di browser

Proyek Pages `identcloud` menggunakan Direct Upload. [GitHub Actions](../.github/workflows/pages.yml) menjalankan pemeriksaan, membangun situs, lalu menerbitkan isi `dist` pada setiap push ke `main`. Wrangler membaca nama cabang produksi proyek dari Cloudflare. Siapa pun yang membuka situs dapat mengunduh bobot model dan pengklasifikasinya.

### Aktivasi sekali

1. Buat [token Cloudflare untuk Pages](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/) dengan izin **Account → Cloudflare Pages → Edit**. Batasi ke akun yang memiliki proyek `identcloud`.
2. Di GitHub buka **Settings → Secrets and variables → Actions**. Pada tab **Variables** simpan ID akun dalam variabel repositori `CLOUDFLARE_ACCOUNT_ID`. Pada tab **Secrets** simpan token dalam rahasia repositori `CLOUDFLARE_API_TOKEN`. Jangan menaruh token di kode, log, atau ZIP. Hanya langkah penerbitan yang menerima token tersebut.
3. Buka **Actions → Terbitkan IdentCloud → Run workflow** pada `main` untuk menguji sambungan. Pastikan kedua tugas berhasil dan commit produksi di **Cloudflare → Workers & Pages → identcloud → Deployments** sesuai dengan GitHub. Jika pemeriksaan gagal, versi publik sebelumnya tetap berjalan.

### Penerbitan manual jika diperlukan

1. Di folder proyek jalankan `npm ci`, `npm run build:pages` dan `npm run test:pages`. Model dipotong menjadi lima berkas untuk memenuhi batas ukuran per berkas. Browser memeriksa SHA-256 setelah menyatukan potongan.
2. Di Workers & Pages, buka proyek identcloud dan buat deployment produksi. Unggah **isi** folder `dist` sebagai ZIP. Pastikan `index.html`, `_headers`, folder `models` dan `ort` berada di tingkat teratas. Jangan unggah ZIP kode sumber atau berkas konfigurasi lokal.
3. Verifikasi alamat `https://identcloud.pages.dev`. Pada Custom domains tambahkan `identcloud.my.id` dan, jika digunakan, `www.identcloud.my.id`. Tinjau perubahan DNS pada setiap nama dan tunggu sampai domain serta sertifikat HTTPS aktif.
4. Untuk menjalankan pemeriksaan pada situs yang sudah terbit, isi `$env:PAGES_TEST_URL = "https://identcloud.my.id"` di PowerShell dan jalankan `npm run test:pages`. Pengujian kamera menggunakan simulasi. Uji kamera fisik memerlukan izin pengunjung di browser.

## Alternatif untuk menjalankan server Next.js

Petunjuk berikut berlaku untuk server terpisah. Docker, Nginx dan sertifikat origin tidak diperlukan untuk versi statis Pages.

## 1. Jalankan layanan inferensi

Gunakan server Linux x86-64 dengan Docker, CPU dan RAM yang cukup untuk dua analisis serentak. Uji kapasitas pada perangkat tujuan sebelum menerima trafik. Next.js menjalankan Sharp dan ONNX Runtime di Node.js. Cloudflare berperan sebagai DNS dan proksi. Model tidak dijalankan di Workers.

Siapkan domain, akses DNS Cloudflare, alamat origin, Nginx dengan modul realip, sertifikat TLS dan kunci privat di luar direktori proyek. Ganti `awan.example.com` di seluruh contoh. Nilai `APP_ORIGIN` adalah origin publik lengkap dengan skema HTTPS, tanpa jalur. Mode lokal memproses foto di server milik pengelola. Permintaan melalui domain publik juga melewati Cloudflare dan Nginx. Tidak diperlukan token API model.

Jalankan dari akar proyek pada host Linux.

```sh
docker build -t identcloud:1 .
docker run -d --name identcloud --restart unless-stopped \
  -p 127.0.0.1:3210:3000 --cap-drop ALL --security-opt no-new-privileges \
  -e AWAN_MODE=local -e APP_ORIGIN=https://awan.example.com identcloud:1
docker inspect --format '{{.State.Health.Status}}' identcloud
curl -fsSI http://127.0.0.1:3210/
```

Tunggu status `healthy`. Cek ini hanya menguji halaman utama. Tahap build kontainer juga mencoba membuka bobot. Uji foto setelah domain dan TLS terhubung. Kontainer mendengarkan pada port 3000 secara internal dan dipublikasikan hanya ke loopback host. Untuk instalasi Node langsung, setel variabel yang sama, gunakan `ONNXRUNTIME_NODE_INSTALL=skip npm ci` pada CPU Linux, jalankan `npm run build` lalu `npm run start -- -p 3210` melalui pengelola proses.

## 2. Lindungi origin dan foto

1. Batasi port 443 origin pada [rentang IP resmi Cloudflare](https://www.cloudflare.com/ips/) dengan firewall untuk IPv4 dan IPv6. Tutup akses publik ke 80, 3000 dan 3210. Batasi akses administrasi secara terpisah. Pertimbangkan [Authenticated Origin Pulls](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/) untuk autentikasi tambahan.
2. Gunakan [contoh Nginx](nginx.conf.example) di konteks `http` pada host khusus. Sesuaikan nama situs, sertifikat, kunci dan server default. Jika memakai alamat IPv6, tambahkan listener TLS IPv6 yang setara untuk kedua blok server. Siapkan `/etc/nginx/cloudflare-realip.conf` berisi satu direktif `set_real_ip_from CIDR;` untuk **setiap** rentang resmi Cloudflare. Perbarui bersama aturan firewall. Jangan percayai semua pengirim. Nilai [CF-Connecting-IP](https://developers.cloudflare.com/fundamentals/reference/http-request-headers/) digunakan untuk pembatasan per IP hanya setelah proksi tepercaya.
3. Periksa dengan `nginx -t` lalu muat ulang Nginx setelah valid. Contoh membatasi unggahan ke 8 MiB dan permintaan API ke rata-rata 10 per menit per IP dengan toleransi 4 tambahan. Aplikasi membatasi 60 percobaan per menit dan dua proses analisis bersamaan per instans. Gunakan batas terpusat saat menambah replika. Cek [limit_req](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) dan [pengaturan streaming](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_request_buffering).
4. Matikan perekaman isi permintaan, logging debug, pelacakan payload dan cache API di semua lapisan. Contoh Nginx menonaktifkan log akses dan buffering permintaan. Hindari modul yang membaca body sebelum diteruskan. Pastikan kebijakan error log, pembersihan berkas sementara dan retensi hosting sesuai komitmen privasi. Jelaskan bahwa foto diunggah melalui Cloudflare ke server saat pengguna menekan tombol analisis.

## 3. Aktifkan HTTPS publik

- Buat rekaman A atau AAAA di Cloudflare dengan status **Proxied**. Pastikan sertifikat edge aktif dan sertifikat origin masih berlaku, cocok dengan hostname serta memiliki rantai tepercaya. Sertifikat publik atau [Origin CA](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/) dapat dipakai. Dengan Origin CA, browser harus mengakses lewat proksi Cloudflare karena sertifikat ini tidak dipercaya langsung oleh browser.
- Pilih [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/). Hindari Flexible. Atur [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) atau aturan pengalihan khusus hostname bila zona juga dipakai situs lain. Foto harus langsung dikirim lewat HTTPS.
- Buat [Cache Rule](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/) **Bypass cache** untuk seluruh hostname aplikasi. Ini juga melindungi HTML dengan nonce CSP unik. Pastikan tidak ada aturan lain yang menimpanya. Jangan gunakan transformasi skrip yang berbenturan dengan CSP.
- Terapkan [Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/) untuk jalur `/api/analyze` sesuai kemampuan paket. Jika penyalahgunaan masih terjadi dan perlu Turnstile, integrasikan komponen dan [verifikasi token di server](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) sebelum pemrosesan foto. Sesuaikan CSP secara terbatas. Turnstile belum diaktifkan dan aplikasi ini tidak membaca token Turnstile.

## 4. Verifikasi sebelum membuka akses

```sh
curl -sSI http://awan.example.com/
curl -fsSI https://awan.example.com/
curl -si -H 'Origin: https://awan.example.com' -H 'Content-Type: image/webp' \
  --data-binary @public/hero.webp https://awan.example.com/api/analyze
```

Periksa pengalihan HTTP ke HTTPS, respons halaman 200, sertifikat, CSP dengan nonce baru tiap pemuatan, dan respons foto JSON `mode=local` dengan `Cache-Control: private, no-store`. Pastikan tidak ada cache HIT pada HTML atau API. Ulangi pemeriksaan akses kamera dengan izin dan penolakan pada ponsel. Uji pembatasan di staging milik sendiri. Pastikan origin tidak terbuka langsung dan tidak ada isi foto di log.

Aktifkan [HSTS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/http-strict-transport-security/) hanya setelah HTTPS dan pembaruan sertifikat teruji. Mulai dengan durasi singkat, tanpa `includeSubDomains` dan tanpa preload. Jika pemeriksaan gagal, tahan rilis dan kembalikan versi kontainer terakhir yang telah diuji, sambil mempertahankan TLS dan proteksi origin.
