<# :
@echo off
rem Copies the config of an installed Heroic into this portable folder.
set "HERE=%~dp0"
set "SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression (Get-Content -Raw -LiteralPath $env:SELF)"
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
#>
$ErrorActionPreference = 'Stop'
try {
  $src  = Join-Path $env:APPDATA 'heroic'
  $data = Join-Path $env:HERE 'data'
  $dst  = Join-Path $data 'heroic'

  if (-not (Test-Path -LiteralPath (Join-Path $env:HERE 'Heroic.exe'))) { throw 'Put this file next to the portable Heroic.exe.' }
  if (-not (Test-Path -LiteralPath $src)) { throw "No Heroic config found in $src" }
  if (Get-Process Heroic -ErrorAction SilentlyContinue) { throw 'Heroic is running. Quit it from the tray icon, then try again.' }

  New-Item -ItemType Directory -Force $data | Out-Null
  if (Test-Path -LiteralPath $dst) {
    $backup = 'heroic.backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
    Rename-Item -LiteralPath $dst -NewName $backup
    Write-Host "Existing portable config kept as data\$backup"
  }

  Write-Host "Copying $src"
  robocopy $src $dst /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NP /XD Cache 'Code Cache' GPUCache DawnGraphiteCache DawnWebGPUCache Crashpad /XF lockfile
  if ($LASTEXITCODE -ge 8) { throw "Copy failed, robocopy code $LASTEXITCODE" }

  # Point paths inside the config at the new folder
  $old = $src.Replace('\', '\\') + '\\'
  $new = $dst.Replace('\', '\\') + '\\'
  Get-ChildItem -LiteralPath $dst -Recurse -File -Filter *.json | ForEach-Object {
    $text = [IO.File]::ReadAllText($_.FullName)
    $fixed = $text.Replace($old, $new)
    if ($fixed -cne $text) { [IO.File]::WriteAllText($_.FullName, $fixed) }
  }
  Write-Host 'Done. Start Heroic.exe.' -ForegroundColor Green
  exit 0
} catch {
  Write-Host "FAILED: $_" -ForegroundColor Red
  exit 1
}
