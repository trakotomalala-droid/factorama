@echo off
title FACTORAMA - serveur du bureau
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe. Installez la version LTS depuis https://nodejs.org & pause & exit /b 1)
node --no-warnings server/start.js
pause
