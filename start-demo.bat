@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 or newer from https://nodejs.org, then run this again. & pause & exit /b)
call npm install --no-audit --no-fund
start "" cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npm run demo
pause
