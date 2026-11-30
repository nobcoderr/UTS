@echo off
cd /d "%~dp0"
echo.
echo  Sistem Informasi Petani Kopi Giri Mekar
echo  Buka http://127.0.0.1:4173
echo.
start "" http://127.0.0.1:4173
node server.js
pause
