@echo off
chcp 65001 >nul
title Huellitas al Dia en vivo
where node >nul 2>nul || (echo Falta Node.js. Instalalo desde https://nodejs.org y vuelve a abrir este archivo. & pause & exit /b 1)
node "%~dp0servidor.js" --abrir
pause
