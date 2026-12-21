# Publikasi IdentCloud melalui Cloudflare

## Penerbitan otomatis melalui Cloudflare Workers Builds

Worker `identcloud` terhubung langsung ke [baliga-04/IdentCloud](https://github.com/baliga-04/IdentCloud). Setiap push ke `main` memicu [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/). Cloudflare menangani build dan penerbitan. [GitHub Actions](../.github/workflows/pages.yml) menjalankan pemeriksaan terpisah pada push ke `main`, pull request, atau permintaan manual. Workflow itu hanya membaca repositori dan tidak memerlukan rahasia Cloudflare di GitHub.

### Konfigurasi dan pemeriksaan rilis

1. Di **Workers & Pages**, pilih Worker **identcloud**. Buka **Settings → Build** untuk memeriksa koneksi GitHub, cabang produksi `main`, direktori akar repositori, perintah build `npm run build`, dan perintah penerbitan `npx wrangler deploy`.
2. Dengan `WORKERS_CI=1`, [skrip build](../scripts/build.mjs) memilih `build:worker`. Skrip menjalankan ESLint, TypeScript, tes unit, lalu `build:pages` untuk menyiapkan berkas statis. Tanpa variabel itu, `npm run build` menyiapkan server Next.js lokal. Untuk mengulang proses Worker di komputer sendiri, jalankan `npm ci`, `npm run build:worker`, lalu `npm run test:pages`.
3. [wrangler.jsonc](../wrangler.jsonc) memasangkan folder `dist` dengan [worker.ts](../worker.ts). Rute `/api/live-weather` ditangani Worker dengan batas 60 permintaan per menit per lokasi Cloudflare. Flag [fetch_redirect_error](https://developers.cloudflare.com/workers/configuration/compatibility-flags/) diperlukan untuk menolak pengalihan penyedia. Model dibagi menjadi lima bagian. Browser memeriksa SHA-256 setelah menyatukan bagian tersebut dan menganalisis foto di perangkat pengguna. Bobot model dapat diunduh oleh pengunjung. Lihat [cara menguji Worker secara lokal](live.md) sebelum publikasi.
4. Setelah push, cocokkan commit di **Builds** dan **Deployments** dengan cabang `main`. Jika Cloudflare menyediakan `WORKERS_CI_COMMIT_SHA`, header `X-IdentCloud-Release` memuat 12 karakter pertama SHA commit. Periksa juga halaman dan sitemap pada domain publik.

```powershell
curl.exe -fsSI https://identcloud.israqjumatul.workers.dev/
curl.exe -fsSI https://identcloud.my.id/
curl.exe -fsSI https://www.identcloud.my.id/
curl.exe -fsS https://identcloud.my.id/sitemap.xml
$env:PAGES_TEST_URL = "https://identcloud.my.id"
$env:LIVE_WEATHER_TEST = "production"
npm.cmd run test:pages
Remove-Item Env:LIVE_WEATHER_TEST, Env:PAGES_TEST_URL
```

Mode `production` mengizinkan pengujian koneksi GFS hanya di domain utama HTTPS. Chrome menggunakan kamera sintetis dan titik contoh yang dibulatkan di Lampung. Uji pembaruan offline mengganti respons hanya di konteks Chrome yang terisolasi. Berkas situs dan data pengguna lain tidak berubah.

### Rute produksi dan pemulihan melalui Pages

Pertahankan CNAME untuk `@` dan `www` yang mengarah ke `identcloud.pages.dev` dengan status **Proxied**. Di **Settings → Domains & Routes** pada Worker, periksa [rute](https://developers.cloudflare.com/workers/configuration/routing/routes/) `identcloud.my.id/*` dan `www.identcloud.my.id/*`. Rute ini menempatkan Worker di depan kedua nama host. Bandingkan header rilis ketiga alamat setelah setiap perubahan rute.

Proyek Pages lama `identcloud` menggunakan Direct Upload dan menyimpan rilis cadangan terpisah. Push ke GitHub tidak memperbarui cadangan tersebut. Jika perlu memulihkan layanan, periksa [situs cadangan](https://identcloud.pages.dev/) dan status kedua domain di **Pages → Custom domains**. Jika cadangan masih layak, lepas kedua rute Worker sambil mempertahankan CNAME dan domain Pages. Setelah perbaikan diuji di `workers.dev`, pasang kembali kedua rute dan periksa header rilis, HTTPS, serta fitur unggah.

Untuk memperbarui cadangan secara manual, unggah ZIP berisi **isi** folder `dist` ke proyek Pages. Pastikan `index.html`, `_headers`, `models` dan `ort` berada di tingkat teratas. Cadangan statis tidak menjalankan endpoint prakiraan. Identifikasi Langsung akan memberi label hasil berbasis foto saja jika API tidak tersedia. Hindari menyertakan kode sumber dan berkas konfigurasi lokal. Pengujian otomatis kamera memakai simulasi. Uji kamera fisik memerlukan izin pengunjung di browser.

## Alternatif untuk menjalankan server Next.js

Petunjuk berikut berlaku untuk server terpisah. Versi statis Workers dan Pages dapat berjalan tanpa Docker, Nginx, atau sertifikat origin yang dikelola sendiri.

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
