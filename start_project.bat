@echo off
chcp 65001 >nul
title MentalEffortTracker Launcher

echo ============================================
echo   MentalEffortTracker Project Starting...
echo ============================================
echo.

:: ─────────────────────────────────────────────
:: Step 1: Backend Server
:: ─────────────────────────────────────────────
echo [1/4] Starting backend server (node server.js)...
start "【1】Backend Server" cmd /k "cd /d D:\GraduationProject\backend && node server.js"
timeout /t 3 /nobreak >nul

:: ─────────────────────────────────────────────
:: Step 2: ngrok HTTP Tunnel
:: ─────────────────────────────────────────────
echo [2/4] Starting ngrok HTTP tunnel (App ^<-^> Backend)...
start "【2】ngrok HTTP 3000" cmd /k "cd /d D:\GraduationProject\backend && ngrok http 3000"
timeout /t 3 /nobreak >nul

:: ─────────────────────────────────────────────
:: Step 3: ngrok TCP Tunnel (happy direct connection to MySQL)
:: ─────────────────────────────────────────────
echo [3/4] Starting ngrok TCP tunnel (happy ^<-^> MySQL)...
start "【3】ngrok TCP 3306" cmd /k "cd /d D:\GraduationProject\backend && ngrok tcp 3306"
timeout /t 3 /nobreak >nul

:: ─────────────────────────────────────────────
:: Step 4: Metro Development Server
:: ─────────────────────────────────────────────
echo [4/4] Starting Metro development server...
start "【4】Metro Dev Server" cmd /k "cd /d D:\GraduationProject\MentalEffortTracker && npx react-native start --reset-cache"

:: ─────────────────────────────────────────────
:: Completion Message
:: ─────────────────────────────────────────────
echo.
echo ============================================
echo   All services have been started!
echo.
echo   Next, please manually:
echo   1. Wait for Metro window to show "waiting on exp://"
echo   2. Start the emulator in Android Studio
echo   3. Open a new cmd and run:
echo      cd D:\GraduationProject\MentalEffortTracker
echo      npx react-native run-android
echo.
echo   Remember to tell happy the TCP port from window【3】!
echo ============================================
echo.
pause