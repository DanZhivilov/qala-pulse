$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$bundledPython = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
$localPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (Test-Path -LiteralPath $localPython) { $runtimePython = $localPython }
elseif (Test-Path -LiteralPath $bundledPython) { $runtimePython = $bundledPython }
else {
    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if (-not $pythonCommand) { throw 'Install Python 3.11 or newer, then run Start again.' }
    & $pythonCommand.Source -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the virtual environment.' }
    $runtimePython = $localPython
    & $runtimePython -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Could not install dependencies.' }
}
# Load KEY=value lines from .env (keys, bot token, feature switches) into this process.
$envFile = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path -LiteralPath $envFile)) { $envFile = Join-Path $PSScriptRoot '.env.example' }
foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
    if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') { Set-Item -Path ("env:" + $Matches[1]) -Value $Matches[2].Trim() }
}
Write-Host 'Qala Pulse: http://127.0.0.1:8765/workspace/'
Write-Host 'Sign in: admin / demo-2026'
Write-Host 'Keep this window open. Ctrl+C stops the server.'
# Open the workspace once the server answers.
Start-Job -ScriptBlock { for ($i = 0; $i -lt 60; $i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:8765/api/health' | Out-Null; Start-Process 'http://127.0.0.1:8765/workspace/'; break } catch { Start-Sleep -Milliseconds 500 } } } | Out-Null
& $runtimePython backend/app.py
