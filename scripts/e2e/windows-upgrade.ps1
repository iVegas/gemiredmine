# Prepares gate G5 on a Windows CI runner (.github/workflows/e2e.yml): installs the published unstable package from its
# App Installer feed, as a user does, and packages the build in src-tauri/target/release as the next version of it.
# e2e/wdio.upgrade.conf.ts then upgrades one to the other. Run it with Windows PowerShell, not pwsh.
#
# The release certificate's key is not needed. Windows takes a package as an upgrade when its name and publisher are
# those of the installed one and its certificate is trusted, so a certificate made here, with the published package's
# publisher as its subject, signs the new one. The key lives only as long as the runner.
#
# Writes E2E_PACKAGE_NAME, E2E_PACKAGE_FAMILY, E2E_OLD_VERSION, E2E_NEW_VERSION and E2E_NEW_PACKAGE to GITHUB_ENV.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($env:CI -ne 'true') { throw 'This trusts a new certificate and deletes app data. It is for a CI runner only.' }

$name = 'com.gemiredmine.app.unstable'
$app = 'Gemiredmine-Unstable'
$feed = 'https://github.com/iVegas/gemiredmine/releases/download/unstable-latest'
$work = Join-Path $env:RUNNER_TEMP 'upgrade'
New-Item -ItemType Directory -Force -Path $work | Out-Null

# What the unpackaged app of the main suite left. A packaged app sees it, and would not start as new.
foreach ($folder in 'gemiredmine-unstable', $name) {
  $path = Join-Path $env:LOCALAPPDATA $folder
  if (Test-Path $path) { Remove-Item -Recurse -Force $path }
}

# The published build, installed as the release notes say.
$certificate = Join-Path $work 'published.cer'
$installer = Join-Path $work "$app.appinstaller"
Invoke-WebRequest -UseBasicParsing -Uri "$feed/$app-self-signed.cer" -OutFile $certificate
Invoke-WebRequest -UseBasicParsing -Uri "$feed/$app.appinstaller" -OutFile $installer
Import-Certificate -FilePath $certificate -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
Add-AppxPackage -AppInstallerFile $installer
$old = Get-AppxPackage -Name $name
if (-not $old) { throw "$name is not installed." }
Write-Host "Installed $($old.PackageFullName), published by $($old.Publisher)"

# This build, one build number on.
$new = New-SelfSignedCertificate -Type CodeSigningCert -Subject $old.Publisher -CertStoreLocation Cert:\CurrentUser\My
$password = [guid]::NewGuid().ToString()
$pfx = Join-Path $work 'upgrade.pfx'
$new | Export-PfxCertificate -FilePath $pfx -Password (ConvertTo-SecureString $password -AsPlainText -Force) | Out-Null
$env:WINDOWS_SIGNING = 'self-signed'
$env:WINDOWS_SELF_SIGNED_PFX_BASE64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx))
$env:WINDOWS_SELF_SIGNED_PASSWORD = $password
$env:WINDOWS_SELF_SIGNED_PUBLISHER = $old.Publisher
$env:GITHUB_RUN_NUMBER = ([version]$old.Version).Revision + 1
Remove-Item $pfx
node scripts/release/package-windows.mjs
if ($LASTEXITCODE -ne 0) { throw 'Packaging failed.' }
Import-Certificate -FilePath "dist\windows\unstable\$app-self-signed.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null

$package = (Resolve-Path "dist\windows\unstable\$app-x64.msix").Path
[xml]$feedFile = Get-Content "dist\windows\unstable\$app.appinstaller"
$newVersion = $feedFile.AppInstaller.MainPackage.Version
if ([version]$newVersion -le [version]$old.Version) {
  throw "This build is $newVersion, which is no upgrade of the published $($old.Version)."
}
Write-Host "Packaged $newVersion as the upgrade of $($old.Version)"

@(
  "E2E_PACKAGE_NAME=$name"
  "E2E_PACKAGE_FAMILY=$($old.PackageFamilyName)"
  "E2E_OLD_VERSION=$($old.Version)"
  "E2E_NEW_VERSION=$newVersion"
  "E2E_NEW_PACKAGE=$package"
) | Out-File -Append -Encoding ascii $env:GITHUB_ENV
