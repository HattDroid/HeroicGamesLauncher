# Turns the packaged app into what people unzip: Zero.exe and zero_files.
param([Parameter(Mandatory)][string]$App, [Parameter(Mandatory)][string]$To)
$ErrorActionPreference = 'Stop'

New-Item -ItemType Directory $To | Out-Null
Move-Item $App "$To/zero_files"
Copy-Item import-from-heroic_windows.bat "$To/zero_files"

# -sdel removes the original
7z a -mx=9 -sdel "$To/zero_files/LICENSES.chromium.7z" "$To/zero_files/LICENSES.chromium.html" | Out-Null
if ($LASTEXITCODE) { Write-Host '::error::The licences were not compressed'; exit 1 }

& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize /win32icon:public\program.ico /reference:System.Windows.Forms.dll "/out:$To\Zero.exe" meta\starter.cs
if ($LASTEXITCODE) { Write-Host '::error::The starter did not compile'; exit 1 }
