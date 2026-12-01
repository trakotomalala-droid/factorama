@echo off
chcp 65001 >nul
title FACTORAMA - arret
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\factorama.ps1" -Action stop
echo.
pause
