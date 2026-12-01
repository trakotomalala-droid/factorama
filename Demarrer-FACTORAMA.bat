@echo off
chcp 65001 >nul
title FACTORAMA - demarrage
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\factorama.ps1" -Action start
echo.
pause
