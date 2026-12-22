# One-click launcher for RetentionIQ Dashboard (Backend + Built Frontend on http://127.0.0.1:8000)
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

Write-Host "Starting RetentionIQ Dashboard on http://127.0.0.1:8000 ..." -ForegroundColor Cyan

# Open browser after a short delay
Start-Job -ScriptBlock {
    Start-Sleep -Seconds 2
    Start-Process "http://127.0.0.1:8000"
} | Out-Null

# Start FastAPI (serves both API + built React frontend)
& ".\.venv\Scripts\uvicorn.exe" api.main:app --host 127.0.0.1 --port 8000
