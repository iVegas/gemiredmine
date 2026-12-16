# Downloads the msedgedriver that matches the WebView2 runtime on this machine, for the end-to-end tests on Windows
# (.github/workflows/e2e.yml). tauri-driver drives the app through it, and it must be the runtime's exact version.
# Prints the path of msedgedriver.exe.
#
#   $driver = scripts/e2e/windows-driver.ps1 -Destination $env:RUNNER_TEMP\msedgedriver
param([Parameter(Mandatory = $true)][string]$Destination)
$ErrorActionPreference = 'Stop'

# The Evergreen WebView2 runtime records its version under EdgeUpdate, for the machine or for the user.
$client = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$keys = @(
  "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$client",
  "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$client",
  "HKCU:\Software\Microsoft\EdgeUpdate\Clients\$client"
)
$version = $null
foreach ($key in $keys) {
  $value = (Get-ItemProperty -Path $key -Name pv -ErrorAction SilentlyContinue).pv
  if ($value -and $value -ne '0.0.0.0') { $version = $value; break }
}
if (-not $version) { throw 'The WebView2 runtime is not installed, so there is no msedgedriver to match.' }
Write-Host "WebView2 runtime $version"

New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$zip = Join-Path $Destination 'edgedriver_win64.zip'
Invoke-WebRequest -Uri "https://msedgedriver.microsoft.com/$version/edgedriver_win64.zip" -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $Destination -Force
$driver = Join-Path $Destination 'msedgedriver.exe'
if (-not (Test-Path $driver)) { throw "No msedgedriver.exe in the download for $version." }
$driver
