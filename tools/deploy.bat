@echo off
setlocal
set "SCRIPT=%~dp0deploy.ps1"
start "" /b powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%SCRIPT%" -InstallRoot "C:\MSEB_COOP"
exit /b 0
