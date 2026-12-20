@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Instal Node.js 24 LTS terlebih dahulu, lalu buka kembali peluncur ini.
  pause
  exit /b 1
)
for %%M in (models\siglip2.onnx models\head.json) do if not exist "%%M" (
  echo Model tidak ditemukan. Ekstrak seluruh isi ZIP terlebih dahulu.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\next.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto gagal
)
if not exist ".next\BUILD_ID" (
  call npm.cmd run build
  if errorlevel 1 goto gagal
)
echo Buka http://127.0.0.1:3210/ setelah server siap. Tekan Ctrl+C untuk berhenti.
call npm.cmd start -- -p 3210
if errorlevel 1 goto gagal
exit /b 0
:gagal
echo Jika port 3210 telah dipakai IdentCloud, buka http://127.0.0.1:3210/
echo Untuk kendala lain, periksa pesan di atas dan README.md.
pause
exit /b 1
