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
Write-Host 'Qala Pulse: http://127.0.0.1:8765'
Write-Host 'Demo account: admin / demo-2026. Synthetic data only.'
Write-Host 'Keep this window open. Ctrl+C stops the server.'
& $runtimePython backend/app.py
