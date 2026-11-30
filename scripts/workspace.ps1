param(
  [ValidateSet('Check','Dev','Build')][string]$Mode = 'Check',
  [Parameter(Mandatory=$true)][string]$RustToolchain
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$bin = Join-Path (Resolve-Path -LiteralPath $RustToolchain).Path 'bin'
foreach ($name in @('cargo.exe','rustc.exe','rustdoc.exe')) {
  if (-not (Test-Path -LiteralPath (Join-Path $bin $name))) { throw "Missing real compiler: $name" }
}
if ((Test-Path -LiteralPath (Join-Path $bin 'rustup.exe')) -or $bin -match '[\\/]\.cargo[\\/]bin$') { throw 'Do not pass a rustup shim directory.' }
Set-Location $root
$env:CARGO_HOME = Join-Path $root '.cargo-home'
$env:CARGO = Join-Path $bin 'cargo.exe'
$env:RUSTC = Join-Path $bin 'rustc.exe'
$env:RUSTDOC = Join-Path $bin 'rustdoc.exe'
$env:PATH = "$bin;$env:PATH"
$env:RUSTUP_AUTO_INSTALL = '0'
$env:npm_config_cache = Join-Path $root '.npm-cache'
$env:TEMP = Join-Path $root '.runtime\temp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $env:TEMP | Out-Null
function Invoke-Checked([string]$Command, [string[]]$Arguments) {
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Command failed ($LASTEXITCODE)" }
}
if ($Mode -eq 'Check') {
  Invoke-Checked 'npm.cmd' @('run','typecheck')
  Invoke-Checked 'npm.cmd' @('test')
  Invoke-Checked 'npm.cmd' @('run','build')
  Invoke-Checked (Join-Path $bin 'cargo.exe') @('test','--locked','--manifest-path','src-tauri/Cargo.toml','--lib')
} elseif ($Mode -eq 'Build') {
  $env:RUSTFLAGS = '-C target-feature=+crt-static'
  Invoke-Checked 'node' @('node_modules/@tauri-apps/cli/tauri.js','build','--runner',$env:CARGO,'--no-bundle','--','--locked')
} else {
  Invoke-Checked 'node' @('node_modules/@tauri-apps/cli/tauri.js','dev','--runner',$env:CARGO,'--','--locked')
}
