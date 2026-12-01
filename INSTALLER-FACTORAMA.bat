@echo off
chcp 65001 >nul
title FACTORAMA - installation
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\factorama.ps1" -Action install
echo.
pause
