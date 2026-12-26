param([string]$InstallRoot = "C:\MSEB_COOP")

$pidFile = Join-Path $InstallRoot "logs\app.pid"
if (-not (Test-Path $pidFile)) {
    Write-Host "MSEB COOP is not running."
    exit 1
}

$pid = [int](Get-Content $pidFile)
$process = Get-Process -Id $pid -ErrorAction SilentlyContinue
if ($process) {
    Write-Host "MSEB COOP is running (PID $pid)."
    Write-Host "URL: http://localhost:3000"
    Write-Host "Logs: $InstallRoot\logs"
    exit 0
}

Write-Host "MSEB COOP is not running; stale PID file found."
exit 1
