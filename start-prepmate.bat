@echo off
title prepmaTE startup
echo ==========================================
echo  prepmaTE - starting your project
echo ==========================================
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing dependencies, this takes a couple of minutes the first time...
  call npm install
  if errorlevel 1 (
    echo Install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo Starting prepmaTE... your browser will open at http://localhost:5173
start "" http://localhost:5173
call npm run dev
pause
