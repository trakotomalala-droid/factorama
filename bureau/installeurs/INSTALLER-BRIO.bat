@echo off
chcp 65001 >nul
title Installation de Brio
cd /d "%~dp0"
echo.
echo   Installation de Brio, le compagnon de FACTORAMA
echo   ------------------------------------------------
if not exist "Brio\Brio.exe" (
  echo   Le dossier Brio est introuvable a cote de ce fichier. Dezippez d abord le dossier en entier.
  pause
  exit /b 1
)
taskkill /im Brio.exe /f >nul 2>&1
set "DEST=%LOCALAPPDATA%\Programs\Brio"
if exist "%DEST%" rmdir /s /q "%DEST%"
robocopy "Brio" "%DEST%" /e /njh /njs /ndl /nfl /nc /ns >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir=Join-Path $env:LOCALAPPDATA 'Programs\Brio'; Get-ChildItem -Recurse -LiteralPath $dir | Unblock-File; $sh=New-Object -ComObject WScript.Shell; foreach($f in @([Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('Desktop'))){ $l=$sh.CreateShortcut((Join-Path $f 'Brio.lnk')); $l.TargetPath=(Join-Path $dir 'Brio.exe'); $l.Save() }"
echo   Brio est installe. Je le lance !
echo   Au premier lancement, tapez l adresse de FACTORAMA (par exemple http://factorama:8080).
start "" "%DEST%\Brio.exe"
timeout /t 3 >nul
