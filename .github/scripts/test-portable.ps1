# Runs the packaged app the way a user would, from a copy that was "moved".
param([Parameter(Mandatory)][string]$App)
$ErrorActionPreference = 'Stop'

$root = Join-Path $env:RUNNER_TEMP 'moved here (1)\Heroic'
New-Item -ItemType Directory -Force (Split-Path $root) | Out-Null
Copy-Item -Recurse $App $root
$exe = "$root\Heroic.exe"
$data = "$root\data"
'{0:N0} MB unpacked' -f ((Get-ChildItem -Recurse $root | Measure-Object Length -Sum).Sum / 1MB)

# A sideloaded .bat, stored with the path of a folder that no longer exists
$game = "$root\Games\my game (test)"
New-Item -ItemType Directory -Force $game, "$data\heroic\sideload_apps", "$data\heroic\store" | Out-Null
Set-Content "$game\start game.bat" "@echo off`r`necho started>>`"%~dp0marker.txt`""
Set-Content -NoNewline "$data\location.txt" 'Q:\old place\Heroic'
@{ games = @(@{
  runner = 'sideload'; app_name = 'ci-bat'; title = 'CI bat'
  install = @{ executable = 'Q:\old place\Heroic\Games\my game (test)\start game.bat'; platform = 'Windows'; is_dlc = $false }
  art_cover = ''; art_square = ''; is_installed = $true; canRunOffline = $true
}) } | ConvertTo-Json -Depth 5 | Set-Content "$data\heroic\sideload_apps\library.json"
'{"skipVcRuntime": true}' | Set-Content "$data\heroic\store\config.json"

function Fail($text) {
  Write-Host "FAILED: $text"
  Get-ChildItem -Recurse "$data\logs" -Filter *.log -ErrorAction Ignore | ForEach-Object {
    Write-Host "--- $($_.FullName)"; Get-Content $_.FullName -Tail 80 | Write-Host
  }
  Get-Process Heroic -ErrorAction Ignore | Stop-Process -Force
  exit 1
}
function WaitFor($seconds, [scriptblock]$condition) {
  $end = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $end) { if (& $condition) { return $true }; Start-Sleep -Milliseconds 500 }
  return $false
}
function Starts { if (Test-Path "$game\marker.txt") { @(Get-Content "$game\marker.txt").Count } else { 0 } }
function Renderers {
  @(Get-CimInstance Win32_Process -Filter "Name='Heroic.exe'" | Where-Object CommandLine -Match '--type=renderer').Count
}
function Memory { '{0:N0} MB' -f ((Get-Process Heroic | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB) }

# 1. Launch without interface: works after a move, then exits by itself
$p = Start-Process $exe '--no-gui', '"heroic://launch?appName=ci-bat&runner=sideload"' -PassThru
if (-not (WaitFor 90 { (Starts) -eq 1 })) { Fail 'the bat file did not start' }
if (-not $p.WaitForExit(60000)) { Fail 'the app did not exit after the game' }
Write-Host 'ok  bat file starts after the folder moved'

# 2. Interface starts
Start-Process $exe
if (-not (WaitFor 60 { (Renderers) -ge 1 })) { Fail 'the interface did not start' }
Start-Sleep 25
if ((Renderers) -lt 1) { Fail 'the interface stopped' }
Write-Host "ok  interface runs, memory: $(Memory)"

# 3. Launching hidden starts the game and ends the interface process
Start-Process $exe '"heroic://launch?appName=ci-bat&runner=sideload&gui=false"'
if (-not (WaitFor 60 { (Starts) -eq 2 })) { Fail 'the second launch did not start' }
if (-not (WaitFor 40 { (Renderers) -eq 0 })) { Fail 'the hidden interface kept running' }
Start-Sleep 3
Write-Host "ok  interface unloaded while hidden, memory: $(Memory)"

# 4. Opening the app again brings the interface back
Start-Process $exe
if (-not (WaitFor 40 { (Renderers) -ge 1 })) { Fail 'the interface did not come back' }
Start-Sleep 10
if ((Renderers) -lt 1) { Fail 'the interface stopped after coming back' }
Write-Host 'ok  interface comes back'

Get-Process Heroic | Stop-Process -Force
Start-Sleep 2

# 5. Nothing written outside the folder
$leaks = @("$env:APPDATA\heroic", "$env:APPDATA\Heroic Games Launcher", "$env:LOCALAPPDATA\Heroic",
  "$env:USERPROFILE\Games\Heroic", 'HKCU:\Software\Classes\heroic') | Where-Object { Test-Path $_ }
if ($leaks) { Get-ChildItem -Recurse $leaks -ErrorAction Ignore | Select-Object -First 20 | Out-String | Write-Host; Fail "written outside the app folder: $leaks" }
Write-Host 'ok  nothing written outside the app folder'
exit 0
