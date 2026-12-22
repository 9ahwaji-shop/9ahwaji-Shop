@echo off
title 9ahwaji Store — Localhost Server
cd /d "%~dp0.."
echo Starting 9ahwaji Store on http://localhost:3000 ...
start "" "http://localhost:3000"
node server\server.js
pause
