@echo off
cd /d "%~dp0web" || exit /b 1
set "MONGO_URI=mongodb://localhost:27217/?replicaSet=rs0&directConnection=true"
set "DB_NAME=smartshuttle"
set "PORT=3000"
if not exist node_modules (
 call npm ci
 if errorlevel 1 goto finish
)
call npm run dev -- --open
:finish
pause
