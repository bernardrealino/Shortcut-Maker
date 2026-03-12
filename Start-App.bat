@echo off
title Shortcut Maker
echo.
echo  ==========================================
echo   Shortcut Maker - Stream Setup Automation
echo  ==========================================
echo.

:: Check if node_modules exists, if not, install
if not exist "%~dp0node_modules" (
    echo  Installing dependencies (first run only)...
    cd /d "%~dp0"
    npm install
    echo.
)

:: Start the server
echo  Starting server...
cd /d "%~dp0"
node server.js

pause
