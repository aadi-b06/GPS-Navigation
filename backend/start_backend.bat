@echo off
cd /d "%~dp0\.."
if exist "build\backend\pune-gps-backend.exe" (
    "build\backend\pune-gps-backend.exe"
) else if exist "backend\pune-gps-backend.exe" (
    "backend\pune-gps-backend.exe"
) else (
    echo Backend executable not found. Build it first.
)