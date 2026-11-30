param(
  [Parameter(Mandatory=$true)][string]$PrivateKey,
  [string]$Executable = '',
  [string]$OutputDirectory = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$version = (Get-Content -Raw -LiteralPath "$root\package.json" | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Publish a stable version (x.y.z).' }
if (-not $Executable) { $Executable = "$root\src-tauri\target\release\desktop-calendar-widget.exe" }
if (-not $OutputDirectory) { $OutputDirectory = "$root\releases\online-$version" }
if ((Get-Item -LiteralPath $Executable).VersionInfo.ProductVersion -ne $version) { throw 'EXE version does not match package.json.' }
if (-not (Test-Path -LiteralPath $PrivateKey -PathType Leaf)) { throw 'Missing private signing key.' }
if (Test-Path -LiteralPath $OutputDirectory) { throw 'Preserve the existing signed release; use a new output directory.' }
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
Copy-Item -LiteralPath $Executable -Destination "$OutputDirectory\desktop-calendar-widget.exe"
$notes = Get-Content -Raw -LiteralPath "$root\docs\更新说明-$version.md"
$notes = ($notes -split '\r?\n' | Where-Object { $_ -match '^- ' } | ForEach-Object { $_.Replace('**', '').Replace([string][char]96, '').TrimStart('-', ' ') }) -join "`n"
$manifest = [ordered]@{
  format = 1
  version = $version
  platform = 'windows-x86_64'
  notes = $notes
  url = "https://github.com/ymlswg/game-calendar/releases/download/v$version/desktop-calendar-widget.exe"
  sha256 = (Get-FileHash -LiteralPath $Executable -Algorithm SHA256).Hash.ToLowerInvariant()
  size = (Get-Item -LiteralPath $Executable).Length
}
$path = Join-Path $OutputDirectory 'game-calendar-update.json'
[System.IO.File]::WriteAllText($path, ($manifest | ConvertTo-Json), [System.Text.UTF8Encoding]::new($false))
$env:TEMP = Join-Path $root '.runtime\temp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $env:TEMP | Out-Null
# Signer reads the private key from its file; it never becomes a command-line value.
$signArgs = @('signer', 'sign', '-f', $PrivateKey)
if (-not $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) { $signArgs += '--password=' }
& node "$root\node_modules\@tauri-apps\cli\tauri.js" @signArgs $path
if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
Get-ChildItem -LiteralPath $OutputDirectory | Select-Object Name, Length
