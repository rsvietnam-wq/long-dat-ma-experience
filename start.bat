
@echo off
title LONG DAT MA - NODE LOCAL SERVER
cd /d "%~dp0"

echo LONG DAT MA local server
echo Website: http://127.0.0.1:8765/
echo Quan ly menu: http://127.0.0.1:8765/menu-manager.html
echo Nhan Ctrl+C de dung server.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Khong tim thay Node.js trong PATH. Hay cai Node.js va mo lai start.bat.
  pause
  exit /b 1
)

node server.js
if errorlevel 1 pause
