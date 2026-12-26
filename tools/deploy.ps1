param(
    [string]$RepoUrl = "https://github.com/seasonalindiapune/mseb.git",
    [string]$InstallRoot = "C:\MSEB_COOP",
    [switch]$InstallPython
)

$ErrorActionPreference = "Stop"

function Write-Log {
    param([string]$Message)
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[$stamp] $Message"
}

function Ensure-Winget {
    if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
        throw "Windows Package Manager (winget) is required. Install App Installer from Microsoft Store, then rerun this script."
    }
}

function Ensure-Git {
    if (Get-Command git.exe -ErrorAction SilentlyContinue) { return }
    Write-Log "Installing Git..."
    winget.exe install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
}

function Ensure-Node {
    if (Get-Command node.exe -ErrorAction SilentlyContinue) { return }
    $nodePath = "C:\Program Files\nodejs\node.exe"
    if (Test-Path $nodePath) {
        $env:Path += ";C:\Program Files\nodejs"
        return
    }
    Write-Log "Installing Node.js LTS..."
    winget.exe install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
    if (Test-Path $nodePath) { $env:Path += ";C:\Program Files\nodejs" }
}

function Ensure-Python {
    if (-not $InstallPython) { return }
    if (Get-Command python.exe -ErrorAction SilentlyContinue) { return }
    Write-Log "Installing Python 3.12..."
    winget.exe install --id Python.Python.3.12 -e --source winget --accept-package-agreements --accept-source-agreements
}

Ensure-Winget
Ensure-Git
Ensure-Node
Ensure-Python

$git = (Get-Command git.exe -ErrorAction SilentlyContinue).Source
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $git) { $git = "C:\Program Files\Git\bin\git.exe" }
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
if (-not (Test-Path $git)) { throw "Git was not found after installation." }
if (-not (Test-Path $node)) { throw "Node.js was not found after installation." }

New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null

if (-not (Test-Path (Join-Path $InstallRoot ".git"))) {
    Write-Log "Downloading application from $RepoUrl..."
    & $git clone $RepoUrl $InstallRoot
    if ($LASTEXITCODE -ne 0) { throw "Git clone failed." }
} else {
    Write-Log "Updating application code..."

    $database = Join-Path $InstallRoot "data\database.db"
    $databaseBackup = $null
    if (Test-Path $database) {
        $databaseBackup = Join-Path $env:TEMP ("mseb_database_" + [guid]::NewGuid().ToString() + ".db")
        Copy-Item $database $databaseBackup -Force
    }

    Push-Location $InstallRoot
    try {
        & $git fetch origin
        if ($LASTEXITCODE -ne 0) { throw "Git fetch failed." }
        & $git reset --hard origin/main
        if ($LASTEXITCODE -ne 0) { throw "Git reset failed." }
    } finally {
        Pop-Location
    }

    if ($databaseBackup -and (Test-Path $databaseBackup)) {
        New-Item -ItemType Directory -Force -Path (Join-Path $InstallRoot "data") | Out-Null
        Copy-Item $databaseBackup $database -Force
        Remove-Item $databaseBackup -Force
        Write-Log "Existing database preserved."
    }
}

Push-Location $InstallRoot
try {
    $npm = Join-Path (Split-Path $node -Parent) "npm.cmd"
    if (-not (Test-Path $npm)) { throw "npm.cmd was not found beside Node.js." }

    Write-Log "Installing Node.js modules..."
    & $npm install --omit=dev
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
} finally {
    Pop-Location
}

New-Item -ItemType Directory -Force -Path (Join-Path $InstallRoot "logs") | Out-Null

Write-Log "Starting MSEB COOP in the background..."
& (Join-Path $InstallRoot "tools\start-app.ps1") -InstallRoot $InstallRoot

Write-Log "Deployment complete."
Write-Log "Application: http://localhost:3000"
Write-Log "Logs: $InstallRoot\logs"
