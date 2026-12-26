param(
    [string]$RepoUrl = "https://github.com/seasonalindiapune/mseb.git",
    [string]$InstallRoot = "C:\MSEB_COOP",
    [switch]$InstallPython
)

$ErrorActionPreference = "Stop"

function Ensure-Git {
    $git = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($git) { return $git.Source }

    $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $winget) { throw "Install 'App Installer' from Microsoft Store, then rerun this script." }

    Write-Host "Installing Git..."
    winget.exe install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements

    $git = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($git) { return $git.Source }

    $candidate = "C:\Program Files\Git\bin\git.exe"
    if (Test-Path $candidate) { return $candidate }
    throw "Git was not found after installation. Open a new PowerShell window and rerun this script."
}

$git = Ensure-Git
New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null

if (-not (Test-Path (Join-Path $InstallRoot ".git"))) {
    Write-Host "Downloading MSEB COOP into $InstallRoot..."
    & $git clone $RepoUrl $InstallRoot
    if ($LASTEXITCODE -ne 0) { throw "Unable to download the repository." }
}

$deployScript = Join-Path $InstallRoot "tools\deploy.ps1"
if (-not (Test-Path $deployScript)) { throw "Deployment script was not found in the downloaded repository." }

$params = @{
    RepoUrl = $RepoUrl
    InstallRoot = $InstallRoot
}
if ($InstallPython) { $params.InstallPython = $true }

& $deployScript @params
