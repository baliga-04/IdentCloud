# Panduan desain dan isi katalog

Tujuan halaman pertama adalah membantu pengamat memilih foto atau membuka kamera, lalu membandingkan hasilnya dengan ciri awan yang bisa dilihat sendiri.

## Arah visual

- Gunakan langit asli dari sesi awal sebagai latar lebar. Pertahankan kontur putih awan di kanan. Letakkan judul dan tindakan di sisi langit biru dengan lapisan gelap secukupnya untuk keterbacaan. Pada ponsel, periksa pergeseran titik fokus foto agar bagian putih tidak menimpa teks putih.
- Gunakan Plus Jakarta Sans, judul besar dengan jarak huruf rapat, dan bobot sedang untuk bacaan. Pertahankan teks isi di kisaran 16–18 piksel. Pakai ikon Lucide bersama label tindakan.
- Palet acuan memadukan tinta biru tua `#102947`, aksen `#0752BA`, dan kertas putih. Hindari bayangan berlapis. Gunakan jarak dan kesejajaran untuk mengelompokkan judul, foto, dan keterangan.
- Tempatkan judul katalog dan filter dalam satu baris jika cukup lebar. Utamakan foto dan nama genus. Tampilkan detail saat dipilih agar pengunjung mudah membandingkan bentuk awan.

## Bahasa dan interaksi

- Gunakan kata kerja langsung seperti “Unggah foto”, “Buka kamera”, dan “Analisis foto”. Sediakan pemilih berkas yang setara dengan seret dan lepas.
- Tampilkan pratinjau sebelum analisis. Saat kamera ditutup, matikan semua trek video. Jelaskan sebab kegagalan serta pemulihannya, misalnya “Akses kamera ditolak. Unggah foto dari galeri atau izinkan kamera di peramban.”
- Tampilkan nama genus sebagai perkiraan. Ciri katalog adalah petunjuk untuk dibandingkan. Model tidak memastikan setiap ciri itu muncul pada foto. Saat foto kurang jelas, minta foto baru tanpa mengarang persentase atau rincian cuaca.
- Sasaran sentuh dianjurkan minimal 44 × 44 piksel. Gunakan fokus yang jelas, label aksesibel, penanda filter aktif selain warna, pemberitahuan status untuk pembaca layar, dan hentikan animasi dekoratif saat pengurangan gerakan aktif. Pastikan dialog dapat ditutup dengan Escape dan fokus kembali ke pemicu.

## Dasar ilmiah katalog

Sepuluh nama di [katalog](../lib/catalog.ts) mengikuti [daftar genus WMO](https://cloudatlas.wmo.int/en/clouds-genera.html). Genus merupakan kelompok utama. [Spesies](https://cloudatlas.wmo.int/en/clouds-species.html) merinci bentuk atau struktur dalam kelompok tersebut. Foto tunggal tidak cukup untuk mengukur ketinggian awan.

[International Cloud Atlas §2.2.1.2](https://cloudatlas.wmo.int/en/clouds-definitions.html) menjelaskan tiga tingkat ketinggian yang saling tumpang tindih dan berubah menurut lintang. Filter “Vertikal” menyoroti cara awan tumbuh. Cumulus dan Cumulonimbus lazimnya berdasar rendah dan dapat menjulang ke lapisan lain. Nimbostratus masuk kelompok menengah meski bisa meluas ke tingkat rendah dan tinggi.

## Pemeriksaan tampilan

Periksa antarmuka sempit dan lebar, pembesaran teks, navigasi papan ketik, kelengkapan informasi saat kamera gagal, dan tampilan hasil dengan nama panjang seperti Cirrocumulus dan Cumulonimbus. Target kontras teks biasa minimal 4,5 banding 1 dan teks besar minimal 3 banding 1.

## Audit antarmuka lokal

Peninjauan tangkapan layar Chrome pada lebar 320, 390, 768, 1024, 1280, dan 1440 piksel menunjukkan kedua tindakan utama dan awal katalog terlihat di semua ukuran tersebut. Penanda Cumulus terhubung secara visual dengan awan dan tetap terpisah dari tombol kamera. Katalog menampilkan foto dengan tekstur berbeda tanpa bingkai kartu tambahan. Pada layar sempit, menu berpindah ke tombol dan foto tersusun dalam satu atau dua kolom.

Temuan dan tindakan yang disarankan selama tinjauan awal

- Pada lebar 320 piksel, filter Vertikal sendirian di baris kedua. Susun filter menjadi dua baris berisi tiga dan dua pilihan. Pertahankan tinggi sentuh 44 piksel.
- Jarak kata pada judul “Kenali awan” terlalu rapat. Renggangkan huruf dan tambahkan jarak antarkata agar batas kedua kata terbaca.
- Di ponsel, teks putih jatuh di atas puncak awan yang terang. Pada tablet, masalah serupa muncul pada petunjuk format berkas. Perkuat lapisan biru di bawah teks dan periksa kembali saat posisi gambar berubah.

Untuk mengecek kontras latar foto, dua tangkapan layar halaman yang sama dibandingkan dalam memori, satu dengan teks dan satu dengan teks transparan. Pada lebar 390 piksel, perkiraan kontras paragraf pada persentil pertama piksel teks putih semula 1,89 banding 1. Percobaan lapisan biru lebih pekat di peramban menghasilkan 5,26 banding 1 pada ukuran yang sama. Teks petunjuk format pada lebar 768 piksel berubah dari 3,47 menjadi 4,82 banding 1 dalam percobaan itu. Sampel ini membantu memilih lapisan latar. Uji tersebut tidak menyatakan kepatuhan WCAG seluruh halaman.

Pemeriksaan ulang [lembar gaya](../app/globals.css) mengonfirmasi penerapan ketiga perubahan tersebut. Delapan skenario Playwright lulus pada putaran kedua, termasuk pengujian aksesibilitas halaman dan panduan, navigasi papan ketik, serta enam lebar layar.
