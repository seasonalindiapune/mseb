# Windows Offline Deployment

The application is Node.js, Express and SQLite. Python is not required by the application.

## First deployment on a new Windows PC

1. Download `deploy.bat` and `deploy-bootstrap.ps1` from the repository.
2. Place both files in the same folder.
3. Double-click `deploy.bat`, or run:

```bat
powershell.exe -NoProfile -ExecutionPolicy Bypass -File deploy-bootstrap.ps1
```

The deployment will:
- install Git and Node.js LTS if missing
- download or update the repository
- preserve the existing `data/database.db` during updates
- install npm packages
- start the application hidden in the background
- close the launcher window
- create logs under `C:\MSEB_COOP\logs`

Open the application at:

http://localhost:3000

## Optional Python installation

Python is not used by this application. To explicitly install Python 3.12 too:

```bat
powershell.exe -NoProfile -ExecutionPolicy Bypass -File deploy-bootstrap.ps1 -InstallPython
```

## Manage the application

Status:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\MSEB_COOP\tools\status-app.ps1
```

Restart:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\MSEB_COOP\tools\start-app.ps1
```

Stop:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\MSEB_COOP\tools\stop-app.ps1
```

## Logs

- `C:\MSEB_COOP\logs\app-YYYY-MM-DD.stdout.log`
- `C:\MSEB_COOP\logs\app-YYYY-MM-DD.stderr.log`
- `C:\MSEB_COOP\logs\app.pid`

The application remains running after deployment scripts close. Internet is only required for the initial downloads and later repository updates; once deployment and npm modules are complete, the application runs locally offline.
