@echo off
cd /d "%~dp0"
title FlipSide
where node >nul 2>nul || (echo Node.js 20 of nieuwer is nodig: https://nodejs.org & pause & exit /b 1)
if not exist node_modules\express (
  call npm install || (pause & exit /b 1)
)
call npm start || pause
