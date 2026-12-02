# Copy desktop user data into var/data for local web:dev.
param(
    [string]$Source = (Join-Path $env:APPDATA "comm-relay")
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path $PSScriptRoot -Parent
$dest = Join-Path $repoRoot "var\data"

if ($env:COMM_RELAY_DATA_DEST) { $dest = $env:COMM_RELAY_DATA_DEST }
if ($env:COMM_RELAY_DATA_SOURCE) { $Source = $env:COMM_RELAY_DATA_SOURCE }

if (-not (Test-Path $Source)) {
    Write-Error "Desktop data directory not found: $Source"
}

New-Item -ItemType Directory -Force -Path $dest | Out-Null

if ((Get-ChildItem -LiteralPath $dest -Force | Measure-Object).Count -gt 0) {
    throw "Destination must be empty: $dest"
}
if ((Test-Path (Join-Path $Source "comm-relay.db-wal")) -or (Test-Path (Join-Path $Source "comm-relay.db-shm"))) {
    throw "Close CommRelay and checkpoint the source database before copying."
}

$files = @("config.json", "comm-relay.db")
foreach ($name in $files) {
    $from = Join-Path $Source $name
    if (Test-Path $from) {
        Copy-Item -Path $from -Destination (Join-Path $dest $name) -Force
        Write-Host "copied $name"
    }
}

$assetsFrom = Join-Path $Source "overlay-assets"
$assetsTo = Join-Path $dest "overlay-assets"
if (Test-Path $assetsFrom) {
    New-Item -ItemType Directory -Force -Path $assetsTo | Out-Null
    Copy-Item -Path (Join-Path $assetsFrom "*") -Destination $assetsTo -Force -Recurse
    $count = @(Get-ChildItem $assetsTo -File).Count
    Write-Host "copied overlay-assets ($count files)"
}

Write-Host "Dev data ready at $dest"
