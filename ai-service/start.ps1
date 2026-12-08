$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (!(Test-Path ".env") -and (Test-Path ".env.example")) { Copy-Item ".env.example" ".env" }
if (!(Test-Path ".venv/Scripts/python.exe")) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        py -m venv .venv
    } else {
        python -m venv .venv
    }
}
$python = Join-Path $PSScriptRoot ".venv/Scripts/python.exe"
& $python -c "import fastapi, faster_whisper, sklearn" 2>$null
if ($LASTEXITCODE -ne 0) {
    & $python -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw "Unable to install FarmLink AI dependencies." }
}
& $python -m uvicorn main:app --host 127.0.0.1 --port 8000
