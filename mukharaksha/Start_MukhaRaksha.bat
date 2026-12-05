@echo off
title MukhaRaksha - Live App & Trained AI Backend
echo Starting MukhaRaksha Trained 7-Class PyTorch AI Backend (Port 8000)...
start "MukhaRaksha AI Backend" cmd /k "cd /d "%~dp0backend" && ..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
timeout /t 2 /nobreak >nul
echo Starting MukhaRaksha Frontend PWA on http://localhost:3000 ...
start "" "http://localhost:3000"
cd /d "%~dp0frontend"
npm run start
pause
