param([string]$InstallRoot = "C:\MSEB_COOP")

$pidFile = Join-Path $InstallRoot "logs\app.pid"
if (-not (Test-Path $pidFile)) {
    Write-Host "MSEB COOP is not marked as running."
    exit 0
}

$wrapperPid = [int](Get-Content $pidFile)
$children = @()
$children += Get-CimInstance Win32_Process -Filter "ParentProcessId = $wrapperPid" -ErrorAction SilentlyContinue | ForEach-Object { $_.ProcessId }

foreach ($childPid in $children) {
    Stop-Process -Id $childPid -Force -ErrorAction SilentlyContinue
}
Stop-Process -Id $wrapperPid -Force -ErrorAction SilentlyContinue
Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
Write-Host "MSEB COOP stopped."
