@echo off
cd /d "%~dp0"
title Globo guia turistica
where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Instalalo desde https://nodejs.org
  pause
  exit /b 1
)
node servidor.js --abrir
if errorlevel 1 pause
