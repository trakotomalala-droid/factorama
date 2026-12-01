@echo off
chcp 65001 >nul
title FACTORAMA - demonstration (fermez cette fenetre pour arreter la demo)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n est pas installe : lancez d abord INSTALLER-FACTORAMA. & pause & exit /b 1)
start "" /min cmd /c "timeout /t 5 >nul & start http://localhost:8081"
node --no-warnings server/seed.js
pause
