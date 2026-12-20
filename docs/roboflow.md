# Roboflow sebagai pilihan tambahan

IdentCloud memilih analisis lokal secara bawaan. Untuk mempertahankan pemrosesan lokal saja, biarkan `ROBOFLOW_API_KEY` kosong. Untuk mengaktifkan pilihan tambahan, simpan kunci privat di variabel lingkungan server tersebut lalu mulai ulang aplikasi. Jangan memakai awalan `NEXT_PUBLIC_` untuk kunci.

Permintaan ke `/api/analyze` hanya memilih layanan eksternal jika menyertakan `x-identcloud-provider: roboflow`, Origin yang sesuai, dan server memiliki kunci. Minta persetujuan pengguna sebelum setiap pengiriman. Aplikasi mengirim salinan JPEG 640 × 640 piksel tanpa metadata asli. Orang, lokasi, dan tulisan yang terlihat tetap dapat dikenali pada gambar. Periksa [kebijakan privasi penyedia](https://roboflow.com/privacy) dan ketentuan akun sebelum mengaktifkan layanan ini. Panggilan dapat memakai kuota atau menimbulkan biaya. Batasi akses di proksi dan pantau kuota akun jika aplikasi tersedia untuk umum.

## Model dan hasil

[Cloud Classification oleh Pradeeps Workspace](https://universe.roboflow.com/pradeeps-workspace-0dhrl/cloud-classification-mf91q-9e2lz) adalah detektor objek RF-DETR Small untuk sepuluh genus awan dalam katalog. Halaman proyek mencantumkan [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Aplikasi memanggil model versi 1 melalui [Serverless Cloud API](https://docs.roboflow.com/guides/run-model-serverless-api) tanpa mendistribusikan bobot model.

Untuk tiap genus, aplikasi menyimpan skor deteksi tertinggi dari semua kotak yang dikembalikan. Skor di bawah 0,40 diabaikan. Jika deteksi kosong, skor teratas di bawah 0,55, atau selisih dua genus teratas di bawah 0,10, hasil dinyatakan belum meyakinkan. Aturan ini belum dikalibrasi. Deteksi lain bisa menunjukkan genus yang hadir bersamaan. Model tidak memiliki kelas langit cerah atau jejak kondensasi.

## Kegagalan dan pengujian

Server mengirim JPEG dalam format base64 dan autentikasi Bearer ke alamat HTTPS tetap. Batas waktu adaptor 10 detik. Pengalihan, respons di atas 256 KiB, label asing, atau skor tidak valid menyebabkan kegagalan. Tidak ada percobaan ulang otomatis. Pilihan lokal tetap tersedia.

Pengujian `tests/roboflow.test.ts` memakai respons simulasi. Pengujian mencakup pemilihan penyedia, format gambar, peringkat kandidat, data tidak valid, serta kegagalan jaringan. Akses ke model aktif dan akurasi pada foto asli belum diverifikasi.
