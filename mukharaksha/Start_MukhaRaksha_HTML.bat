@echo off
title MukhaRaksha - Unified App & Trained 7-Class AI Server
echo Starting MukhaRaksha (Unified HTML Frontend + Trained PyTorch AI) on http://127.0.0.1:8000 ...
start "" "http://127.0.0.1:8000"
cd /d "%~dp0backend"
..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
pause
