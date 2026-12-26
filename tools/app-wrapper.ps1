param([string]$InstallRoot = "C:\MSEB_COOP")

$ErrorActionPreference = "Stop"
Set-Location $InstallRoot

$logs = Join-Path $InstallRoot "logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$date = Get-Date -Format "yyyy-MM-dd"
$stdout = Join-Path $logs "app-$date.stdout.log"
$stderr = Join-Path $logs "app-$date.stderr.log"
$pidFile = Join-Path $logs "app.pid"

Set-Content -Path $pidFile -Value $PID -Encoding ASCII
Add-Content -Path $stdout -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Application process started"
Add-Content -Path $stderr -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Application process started"

$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { $node = Get-Item "C:\Program Files\nodejs\node.exe" -ErrorAction SilentlyContinue }
if (-not $node) { Add-Content -Path $stderr -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Node.js executable not found"; exit 1 }

try {
    & $node.Source app.js 1>> $stdout 2>> $stderr
} finally {
    Add-Content -Path $stdout -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Application process stopped"
}
