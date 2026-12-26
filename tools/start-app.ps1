param([string]$InstallRoot = "C:\MSEB_COOP")

$ErrorActionPreference = "Stop"
$logs = Join-Path $InstallRoot "logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$pidFile = Join-Path $logs "app.pid"
if (Test-Path $pidFile) {
    $existingPid = Get-Content $pidFile -ErrorAction SilentlyContinue
    if ($existingPid) {
        $process = Get-Process -Id ([int]$existingPid) -ErrorAction SilentlyContinue
        if ($process) {
            Write-Host "MSEB COOP is already running (PID $existingPid)."
            exit 0
        }
    }
}

$wrapper = Join-Path $InstallRoot "tools\app-wrapper.ps1"
$arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$wrapper`" -InstallRoot `"$InstallRoot`""
$started = Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList $arguments -WindowStyle Hidden -PassThru
Set-Content -Path $pidFile -Value $started.Id -Encoding ASCII
Write-Host "MSEB COOP started in the background (PID $($started.Id))."
