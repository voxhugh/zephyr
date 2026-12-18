@echo off
title Zephyr Setup Builder

:: ---- UAC self-elevation ----
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [INFO] Requesting administrator privileges...
  powershell.exe -Command "Start-Process '%~f0' -Verb RunAs"
  exit /b
)

echo [OK] Running as administrator
cd /d "%~dp0"

:: ---- node/npm/npx live in WorkBuddy private dir, not on system PATH ----
set "NODE_DIR=C:\Users\voxhu\.workbuddy\binaries\node\versions\22.23.4-6"
set "PATH=%NODE_DIR%;%PATH%"
where npx >nul 2>&1
if %errorlevel% neq 0 (
  echo [ERROR] npx not found. Check NODE_DIR.
  pause
  exit /b 1
)

:: ---- proxy for winCodeSign / nsis downloads ----
set HTTP_PROXY=http://127.0.0.1:7890
set HTTPS_PROXY=http://127.0.0.1:7890
set http_proxy=http://127.0.0.1:7890
set https_proxy=http://127.0.0.1:7890
set CSC_IDENTITY_AUTO_DISCOVERY=false

echo [INFO] Building Windows NSIS setup...
call npx electron-builder --win --x64 > build-final.log 2>&1
set RC=%errorlevel%

echo.
echo ========== BUILD LOG (tail 40) ==========
powershell.exe -Command "Get-Content build-final.log -Tail 40"
echo ========================================
echo.

if %RC% equ 0 (
  echo [SUCCESS] Installer:
  for %%f in (release\*setup*.exe) do echo   %%f
) else (
  echo [FAILED] exit=%RC%. See build-final.log
)
echo.
pause
