# Pelatihan IdentCloud

## Komponen model

Aplikasi memakai [SigLIP 2 Base Patch16 224](https://huggingface.co/google/siglip2-base-patch16-224) versi [ONNX Community int8](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX/tree/dedd1e35000301332db9d8d769b3c0f9d5af72ad/onnx), lisensi [Apache 2.0](../public/apache-2.0.txt). SHA-256 siglip2.onnx adalah 0dd31785a2713f1113ef2272472165c69d580473dae38d7b47568ac587795e70.

Bobot pengolah gambar tetap. Dari RGB 224 × 224 yang dinormalisasi ke rentang −1 sampai 1, skrip mengambil rata-rata 196 vektor token, mengurangi rata-rata data latih, lalu menormalisasi panjang vektor. Regresi logistik multikelas dengan penyeimbangan kelas memetakan 768 fitur ke sepuluh genus dan Contrail. File head.json memuat rata-rata, bobot dan bias. Aplikasi hanya memproses piksel, tanpa nama berkas, label contoh atau metadata.

## Data dan pemisahan

- [Howard-Cloud-X](https://www.kaggle.com/datasets/imbikramsaha/howard-cloudx) menyediakan 1.419 JPG yang terbaca. Ejaan folder Cirroculumulus dinormalisasi ke Cirrocumulus. Sebanyak 271 berkas latih dan 9 berkas uji disisihkan. Tersisa 898 berkas latih dan 241 uji.
- [CCSN](https://www.kaggle.com/datasets/mmichelli/cirrus-cumulus-stratus-nimbus-ccsn-database) menyediakan 2.543 foto. Setelah menyisihkan 219 foto, 2.324 foto dibagi secara berstrata dengan seed 2026 menjadi 1.859 berkas latih dan 465 uji. Kelas Ct berarti jejak kondensasi. Kedua halaman Kaggle mencantumkan CC0. Berkas foto dataset tidak didistribusikan dalam ZIP.
- [Daftar pengecualian](../scripts/exclude.json) mencakup potensi duplikat dan tumpang tindih dengan katalog. Pemeriksaan menggunakan hash berkas, jarak pHash 64 bit hingga 6, jarak hingga 8 bila korelasi luminans minimal 0,95, atau korelasi di atas 0,965. Kriteria ini dapat melewatkan atau keliru menandai foto yang mirip. Fitur piksel identik dengan data uji disisihkan lagi saat latihan.
- Hasil Howard pernah dilihat saat membandingkan rancangan sehingga berfungsi sebagai evaluasi pengembangan. Data uji tidak digunakan untuk menyesuaikan bobot. Prapelatihan model dasar di luar kendali proyek. Satu label per foto dapat mengabaikan awan lain dan beberapa salinan memiliki anotasi berbeda.

## Reproduksi opsional

Aplikasi sudah menyertakan model jadi. Untuk melatih ulang, gunakan salinan proyek dengan Node, dependensi npm dan Python 3.14. Ekstrak data asli ke direktori terpisah. Jalankan perintah ini dari direktori kerja data, sesuaikan jalur proyek. Hapus hasil fitur lama dari alur pelatihan jika model atau input berubah dengan memilih nama berkas keluaran yang baru.

```powershell
$project = 'C:\Proyek\awan'
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install scikit-learn==1.10.0 numpy==2.5.5
node "$project/scripts/embed.mjs" Howard-Cloud-X "$project/models/siglip2.onnx" h.jsonl
node "$project/scripts/embed.mjs" CCSN_v2 "$project/models/siglip2.onnx" ccsn.jsonl
.\.venv\Scripts\python.exe "$project/scripts/train.py" h.jsonl ccsn.jsonl
node --import "$project/node_modules/tsx/dist/loader.mjs" "$project/scripts/scenes.ts" Howard-Cloud-X/test scene-h.json
node --import "$project/node_modules/tsx/dist/loader.mjs" "$project/scripts/scenes.ts" CCSN_v2 scene-c.json
.\.venv\Scripts\python.exe "$project/scripts/measure.py" predictions.json scene-h.json scene-c.json
```

Hentikan server sebelum mengganti head.json. Mulai ulang, lalu jalankan pengujian di README.md. Simpan fitur dan laporan di luar folder publik.
