# Cara Identifikasi Langsung menilai foto

Foto dari kamera diproses di perangkat dengan [model IdentCloud](model.md). Jalur ini memakai SigLIP 2 dan pengklasifikasi yang sama dengan galeri versi Cloudflare. Pemeriksaan tambahan hanya berjalan pada Identifikasi Langsung. Perangkat menyimpan dugaan awal selama proses berlangsung. Pengguna melihatnya setelah pemeriksaan cuaca selesai atau dinyatakan tidak tersedia.

## Apa yang dapat dilihat dari foto

1. Aplikasi memperkecil bingkai menjadi RGB 224 × 224. Jika lebih dari sepertiga piksel sangat gelap (luminans di bawah 45 dari 255) atau hampir putih (di atas 250), pengguna diminta memotret lagi. Penyaring warna dan ketajaman memeriksa bidang yang tampak tertutup objek, langit biru rata, kontras, dan detail tepi. Pada jalur langsung, pemeriksaan fokus juga berlaku ketika hampir seluruh gambar berwarna biru.
2. Model menghitung vektor 768 fitur dari 196 bagian gambar. Aplikasi membandingkan arah vektor ini dengan rata-rata vektor latih menggunakan kemiripan kosinus. Foto yang sangat berbeda dari contoh langit ditahan. Ini penyaring kasar. Dinding, air, layar yang menampilkan awan, kabut, atau pantulan masih bisa lolos. Foto langit asli juga bisa tertahan.
3. Pada foto yang lolos, pengklasifikasi membandingkan sepuluh genus dan jejak pesawat. Seperti di galeri, satu genus dipilih jika skor pertama minimal 0,45 dan selisih dari peringkat kedua minimal 0,15. Label **kuat** mensyaratkan skor pertama minimal 0,80. Label **terbatas** menunjukkan pilihan yang lolos batas biasa. Label **tidak cukup** berarti model menahan pilihan tunggal. Skor ini belum dikalibrasi sebagai peluang benar. Jejak pesawat tidak diberi genus.
4. Untuk mencari kemungkinan beberapa jenis awan, aplikasi membandingkan dua bagian terpisah pada sisi terpanjang foto. Jika bagian pertama gagal melewati syarat kualitas atau mode ketat, pengecekan bagian kedua tidak diperlukan. Hanya dua dugaan kuat yang berbeda yang dapat memunculkan keterangan per area. Jika demikian, keyakinan pada satu genus dibatasi. Urutan alternatif mendahulukan kemungkinan tambahan dari kedua area, lalu genus pesaing dari foto utuh dengan skor setidaknya 0,05. Maksimal dua alternatif ditampilkan. Dua kelas yang berdekatan skornya saja belum menunjukkan dua awan.
5. Aplikasi menyebut warna yang dominan dan membandingkan kecerahan bagian atas dan bawah foto. Selisih rata-rata minimal 20 tingkat dari 255 dilaporkan sebagai perbedaan terang. Keterangan **ciri pembanding** berasal dari katalog agar pengguna dapat memeriksa bentuk awan sendiri. Model tidak mengukur tinggi awan atau menelusuri garis batas tiap objek.

## Cara membaca pemeriksaan cuaca

[Open-Meteo untuk NOAA GFS](https://open-meteo.com/en/docs/gfs-api) menyediakan **prakiraan** tutupan awan pada jam berlaku, dengan kelompok rendah hingga sekitar 3 km, menengah 3–8 km, dan tinggi di atas 8 km. Presipitasi merupakan akumulasi untuk satu jam yang berakhir pada jam berlaku. Waktu berlaku dapat jatuh setelah foto diambil. Indikator siang atau malam mengacu pada waktu prakiraan. Data ini tidak mengukur langsung hujan atau awan di tempat pemotret.

[International Cloud Atlas WMO](https://cloudatlas.wmo.int/en/useful-concepts.html) menjelaskan bahwa lapisan awan saling tumpang tindih dan batasnya berubah menurut lintang. Misalnya, di daerah tropis awan tinggi dapat muncul mulai sekitar 6 km. Pembagian model hanya memberi petunjuk kasar.

Pemeriksaan memerlukan waktu dan posisi yang lolos validasi, bidikan ke atas, satu dugaan visual yang memenuhi syarat, dan kondisi siang menurut model. Jika syarat itu terpenuhi, aplikasi membandingkan pola di bawah. Istilah **luas** berarti tutupan setidaknya separuh petak prakiraan pada lapisan tersebut. Ini batas deskriptif yang dapat diuji, tanpa penambahan bobot pada model visual.

| Dugaan visual | Kondisi prakiraan yang mendukung |
| --- | --- |
| Cirrus, Cirrocumulus, Cirrostratus | Hanya lapisan tinggi yang luas |
| Altocumulus, Altostratus | Hanya lapisan menengah yang luas |
| Stratus, Stratocumulus, Cumulus | Hanya lapisan rendah yang luas, sesuai dengan kemungkinan dasar awan rendah |
| Nimbostratus | Lapisan menengah luas dan ada presipitasi |
| Cumulonimbus | Ketiga lapisan luas dan ada presipitasi |

**Mendukung** menunjukkan bahwa pola prakiraan sesuai dengan salah satu ciri yang diharapkan. Beberapa genus dapat menempati lapisan yang sama. Lapisan yang terpisah bisa menyerupai awan menjulang dalam data model. Prakiraan ini tidak membuktikan konveksi, petir, atau badai.

**Bertentangan** muncul bila prakiraan memberi nol untuk semua tutupan dan presipitasi. Untuk tiga genus tinggi, kondisi yang hanya menunjukkan lapisan rendah luas juga dianggap bertentangan. Aturan sebaliknya berlaku untuk Stratus, Stratocumulus, dan Cumulus. Hasil visual dan alternatif tetap sama.

**Belum dapat memvalidasi** dipakai ketika bukti belum memadai, termasuk banyak lapisan yang saling menutupi, cahaya malam, dan arah bidik yang meragukan. Kamera melihat dari bawah dan dapat menangkap awan di luar petak prakiraan. Awan juga bergerak antara waktu foto dan jam model. Aplikasi ini tidak memakai pengamatan satelit dari atas atau data suhu puncak awan.

## Reproduksi dan batas evaluasi

[Skrip pelatihan](../scripts/train.py) mencetak ambang kemiripan kamera, sekitar 0,874974, dari persentil 2,5 pada 2.757 foto latih. Pilihan persentil dibuat selama pengembangan setelah melihat beberapa contoh katalog. Hitung ulang dan perbarui `MIN_SIMILARITY` di [live-visual.ts](../lib/live-visual.ts) bila model atau data latih berubah.

Pada vektor uji yang tersedia, penyaring kemiripan ini sendiri menahan 17 dari 706 contoh, termasuk 7 dari 667 foto berlabel genus awan. Angka ini mengukur banyaknya contoh yang tertahan. Data uji tersebut tidak mengukur keberhasilan menyaring semua foto nonlangit atau akurasi pemeriksaan cuaca.

Jalankan `node --import tsx --test tests/live-visual.test.ts` dari akar proyek. Tes memakai model ONNX asli pada foto Cumulus, Cirrus, dan pola papan catur sintetis. Uji keputusan menggunakan skor serta prakiraan buatan berlabel khusus di direktori tes. Belum ada evaluasi berpasangan antara hasil kamera, kondisi meteorologi setempat, dan label ahli yang menunjukkan peningkatan akurasi.
