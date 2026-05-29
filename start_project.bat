@echo off
chcp 65001 >nul
title MentalEffortTracker 启动器

echo ============================================
echo   MentalEffortTracker 项目启动中...
echo ============================================
echo.

:: ─────────────────────────────────────────────
:: 第 1 步：后端服务器
:: ─────────────────────────────────────────────
echo [1/4] 启动后端服务器 (node server.js)...
start "【1】后端服务器" cmd /k "cd /d D:\GraduationProject\backend && node server.js"
timeout /t 3 /nobreak >nul

:: ─────────────────────────────────────────────
:: 第 2 步：ngrok HTTP 隧道
:: ─────────────────────────────────────────────
echo [2/4] 启动 ngrok HTTP 隧道 (App ^<-^> 后端)...
start "【2】ngrok HTTP 3000" cmd /k "cd /d D:\GraduationProject\backend && ngrok http 3000"
timeout /t 3 /nobreak >nul

:: ─────────────────────────────────────────────
:: 第 3 步：ngrok TCP 隧道（happy 直连 MySQL）
:: ─────────────────────────────────────────────
echo [3/4] 启动 ngrok TCP 隧道 (happy ^<-^> MySQL)...
start "【3】ngrok TCP 3306" cmd /k "cd /d D:\GraduationProject\backend && ngrok tcp 3306"
timeout /t 3 /nobreak >nul

:: ─────────────────────────────────────────────
:: 第 4 步：Metro 开发服务器
:: ─────────────────────────────────────────────
echo [4/4] 启动 Metro 开发服务器...
start "【4】Metro 开发服务器" cmd /k "cd /d D:\GraduationProject\MentalEffortTracker && npx react-native start --reset-cache"

:: ─────────────────────────────────────────────
:: 完成提示
:: ─────────────────────────────────────────────
echo.
echo ============================================
echo   全部服务已启动！
echo.
echo   接下来请手动操作：
echo   1. 等待 Metro 窗口显示 "waiting on exp://"
echo   2. 在 Android Studio 中启动模拟器
echo   3. 新开一个 cmd 运行：
echo      cd D:\GraduationProject\MentalEffortTracker
echo      npx react-native run-android
echo.
echo   记得把【3】窗口的 TCP 端口告诉 happy！
echo ============================================
echo.
pause