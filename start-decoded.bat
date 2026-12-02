@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==================================================
echo   Decoded - Fak.Shafra (Starting Local Server)
echo ==================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js LTS from https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing project dependencies...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

echo Starting Vite dev server and opening browser...
echo Press Ctrl+C in this window to stop the server.
echo.
call npm run dev -- --open

pause
