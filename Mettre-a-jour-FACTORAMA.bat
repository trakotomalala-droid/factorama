@echo off
chcp 65001 >nul
title FACTORAMA - mise a jour
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\factorama.ps1" -Action update
echo.
pause
