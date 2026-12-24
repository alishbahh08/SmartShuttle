@echo off
cd /d "%~dp0"
docker info >nul 2>&1
if errorlevel 1 (
 echo Open Docker Desktop with Linux containers, wait for the engine, then retry.
 goto failed
)
if not exist .env (
 powershell.exe -NoProfile -Command "Set-Content -Path .env -Encoding ASCII -Value @(('DEMO_PASSWORD='+[guid]::NewGuid().ToString('N')),('GRAFANA_PASSWORD='+[guid]::NewGuid().ToString('N')))"
 if errorlevel 1 goto failed
)
docker compose up -d --build --wait
if errorlevel 1 goto failed
docker compose exec -T api npm run seed
if errorlevel 1 goto failed
echo Register a student. For staff logins, see START-HERE.md and your private .env file.
start "" http://localhost:8080
pause
exit /b 0
:failed
echo Startup stopped. See START-HERE.md for troubleshooting.
pause
exit /b 1
