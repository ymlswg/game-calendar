param([ValidatePattern('^[a-zA-Z0-9-]*$')][string]$Revision = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$version = (Get-Content -Raw -LiteralPath "$root\package.json" | ConvertFrom-Json).version
$packageVersion = if ($Revision) { "$version-$Revision" } else { $version }
$destination = Join-Path $root "releases\Calendar-$packageVersion-Windows-x64"
$archive = "$destination.zip"
$update = Join-Path $root "releases\Calendar-$packageVersion-update"
foreach ($path in @($destination, $archive, $update, "$update.zip")) {
  if (Test-Path -LiteralPath $path) { throw "Release already exists; preserve it: $path" }
}
New-Item -ItemType Directory -Path $destination -Force | Out-Null
Copy-Item -LiteralPath "$root\src-tauri\target\release\desktop-calendar-widget.exe" -Destination $destination
Copy-Item -LiteralPath "$root\docs\便携版使用说明.md" -Destination "$destination\使用说明.md"
Copy-Item -LiteralPath "$root\docs\更新说明-$version.md" -Destination "$destination\更新说明.md"
Copy-Item -LiteralPath "$root\THIRD_PARTY_NOTICES.md","$root\COPYRIGHT.md" -Destination $destination
# Preserve dependency license texts; never copy workspace data or build caches.
$licenses = Join-Path $destination 'licenses'
$crates = Get-ChildItem -LiteralPath "$root\.cargo-home\registry\src\index.crates.io-1949cf8c6b5b557f" -Directory
$npm = @('react', 'react-dom', 'scheduler', 'lucide-react', '@tauri-apps\api', '@tauri-apps\plugin-autostart', '@tauri-apps\plugin-opener', 'js-tokens', 'loose-envify')
foreach ($package in $crates) {
  $texts = Get-ChildItem -LiteralPath $package.FullName -File | Where-Object { $_.Name -match '^(LICENSE|LICENCE|COPYING|NOTICE|UNLICENSE)' }
  if ($texts) {
    $target = Join-Path $licenses "rust\$($package.Name)"
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    $texts | Copy-Item -Destination $target
  }
}
foreach ($package in $npm) {
  if (-not (Test-Path -LiteralPath "$root\node_modules\$package")) { continue }
  $texts = Get-ChildItem -LiteralPath "$root\node_modules\$package" -File | Where-Object { $_.Name -match '^(LICENSE|LICENCE|COPYING|NOTICE|UNLICENSE)' }
  if ($texts) {
    $target = Join-Path $licenses "javascript\$package"
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    $texts | Copy-Item -Destination $target
  }
}
# Some crate license files carry Unix epoch timestamps, outside ZIP's range.
Get-ChildItem -LiteralPath $destination -Recurse -File | Where-Object { $_.LastWriteTime.Year -lt 1980 } | ForEach-Object { $_.LastWriteTime = [datetime]'1980-01-01' }
Compress-Archive -LiteralPath $destination -DestinationPath $archive -CompressionLevel Optimal
Get-FileHash -LiteralPath $archive -Algorithm SHA256
Get-Item -LiteralPath $archive | Select-Object FullName, Length
New-Item -ItemType Directory -Path $update | Out-Null
Copy-Item -LiteralPath "$destination\desktop-calendar-widget.exe" -Destination $update
Copy-Item -LiteralPath "$root\docs\更新说明-$version.md" -Destination "$update\更新说明.md"
Copy-Item -LiteralPath "$destination\licenses" -Destination $update -Recurse
Copy-Item -LiteralPath "$destination\THIRD_PARTY_NOTICES.md","$destination\COPYRIGHT.md" -Destination $update
Compress-Archive -Path "$update\*" -DestinationPath "$update.zip" -CompressionLevel Optimal
Get-FileHash -LiteralPath "$update.zip" -Algorithm SHA256
Get-FileHash -LiteralPath "$update\desktop-calendar-widget.exe" -Algorithm SHA256
Get-Item -LiteralPath "$update.zip" | Select-Object FullName, Length
$hashLines = @($archive, "$update.zip", "$update\desktop-calendar-widget.exe") | ForEach-Object {
  $hash = Get-FileHash -LiteralPath $_ -Algorithm SHA256
  "$($hash.Hash.ToLowerInvariant())  $(Split-Path -Leaf $_)"
}
[System.IO.File]::WriteAllLines((Join-Path $root "releases\SHA256-$packageVersion.txt"), $hashLines)
