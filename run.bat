@echo off
REM ====================================================
REM  THE NOMAD: SURVIVE THE WASTELANDS - launcher
REM  Starts a local web server and opens the game.
REM ====================================================
title THE NOMAD - local server
cd /d "%~dp0"

where python >/dev/null 2>nul
if errorlevel 1 (
  echo.
  echo   Python was not found on this machine.
  echo   Install Python 3 from https://python.org and tick "Add to PATH",
  echo   or serve this folder with any other static web server.
  echo.
  pause
  exit /b 1
)

echo.
echo   THE NOMAD: SURVIVE THE WASTELANDS
echo   Serving this folder at http://localhost:8000 (no browser caching)
echo   Keep this window open while you play. Close it to stop the server.
echo.

start "" http://localhost:8000
python serve.py 8000
