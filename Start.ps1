$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $bundledNode = Get-ChildItem -LiteralPath "$env:LOCALAPPDATA\OpenAI\Codex\runtimes\cua_node" -Filter node.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $bundledNode) { throw 'Install Node.js 22 LTS or newer, then run this script again.' }
    $env:PATH = $bundledNode.DirectoryName + ';' + $env:PATH
}
$env:COREPACK_HOME = Join-Path $PSScriptRoot '.tools\corepack'
if (-not (Test-Path -LiteralPath 'node_modules')) { corepack pnpm install }
corepack pnpm dev
