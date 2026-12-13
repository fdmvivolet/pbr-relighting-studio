@echo off
cd /d "%~dp0"
echo Starting 2.5D PBR Studio Pro on http://localhost:8080 ...
start "" "http://localhost:8080"
python -m http.server 8080
pause
