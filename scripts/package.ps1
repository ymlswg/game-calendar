param([ValidatePattern('^[a-zA-Z0-9-]*$')][string]$Revision = 'r2', [string]$Executable = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$version = (Get-Content -Raw -LiteralPath "$root\package.json" | ConvertFrom-Json).version
$tag = if ($Revision) { "$version-$Revision" } else { $version }
if (-not $Executable) { $Executable = Join-Path $root 'src-tauri\target\release\desktop-calendar-widget.exe' }
if (-not (Test-Path -LiteralPath $Executable)) { throw 'Build the release EXE first.' }
$release = Join-Path $root 'releases'
$full = Join-Path $release "Calendar-$tag-Windows-x64"
$update = Join-Path $release "Calendar-$tag-update"
foreach ($path in @($full,"$full.zip",$update,"$update.zip","$release\SHA256-$tag.txt")) {
  if (Test-Path -LiteralPath $path) { throw "Refusing to overwrite $path" }
}
New-Item -ItemType Directory -Path $full,$update | Out-Null
Copy-Item -LiteralPath $Executable -Destination "$full\desktop-calendar-widget.exe"
Copy-Item -LiteralPath $Executable -Destination "$update\desktop-calendar-widget.exe"
Copy-Item -LiteralPath "$root\docs\USAGE.md" -Destination "$full\使用说明.md"
Copy-Item -LiteralPath "$root\docs\USAGE.md" -Destination "$update\更新说明.md"
Copy-Item -LiteralPath "$root\THIRD_PARTY_NOTICES.md","$root\COPYRIGHT.md" -Destination $full
if (Test-Path -LiteralPath "$root\LICENSE") { Copy-Item -LiteralPath "$root\LICENSE" -Destination $full }
$cargoCache = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $root '.cargo-home' }
$registries = Join-Path $cargoCache 'registry\src'
if (-not (Test-Path -LiteralPath $registries)) { throw 'Missing Cargo source cache for dependency license collection.' }
foreach ($registry in Get-ChildItem -LiteralPath $registries -Directory) {
  foreach ($package in Get-ChildItem -LiteralPath $registry.FullName -Directory) {
    $texts = Get-ChildItem -LiteralPath $package.FullName -File | Where-Object Name -Match '^(LICENSE|LICENCE|COPYING|NOTICE|UNLICENSE)'
    if ($texts) {
      $folder = Join-Path $full "licenses\rust\$($package.Name)"
      New-Item -ItemType Directory -Force -Path $folder | Out-Null
      $texts | Copy-Item -Destination $folder
    }
  }
}
foreach ($name in @('react','react-dom','scheduler','lucide-react','@tauri-apps\api','@tauri-apps\plugin-autostart','js-tokens','loose-envify')) {
  $texts = Get-ChildItem -LiteralPath "$root\node_modules\$name" -File | Where-Object Name -Match '^(LICENSE|LICENCE|COPYING|NOTICE|UNLICENSE)'
  if (-not $texts) { throw "Missing JS license: $name" }
  $folder = Join-Path $full "licenses\javascript\$name"
  New-Item -ItemType Directory -Force -Path $folder | Out-Null
  $texts | Copy-Item -Destination $folder
}
Get-ChildItem -LiteralPath $full -Recurse -File | Where-Object { $_.LastWriteTime.Year -lt 1980 } | ForEach-Object { $_.LastWriteTime = [datetime]'1980-01-01' }
Compress-Archive -LiteralPath $full -DestinationPath "$full.zip" -CompressionLevel Optimal
Compress-Archive -Path "$update\*" -DestinationPath "$update.zip" -CompressionLevel Optimal
$hashes = @("$full.zip","$update.zip","$full\desktop-calendar-widget.exe") | ForEach-Object {
  $hash = Get-FileHash -LiteralPath $_ -Algorithm SHA256
  "$($hash.Hash)  $([System.IO.Path]::GetFileName($_))"
}
$hashes | Set-Content -LiteralPath "$release\SHA256-$tag.txt" -Encoding utf8
$hashes
