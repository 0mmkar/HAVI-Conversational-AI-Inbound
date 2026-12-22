param(
    [Parameter(Position=0)]
    [ValidateSet("setup", "seed", "run", "test", "eval", "purge")]
    [string]$Task = "run"
)

$ErrorActionPreference = "Stop"
$Python = (Resolve-Path ".\.venv\Scripts\python.exe").Path

switch ($Task) {
    "setup" {
        if (-not (Test-Path ".venv")) { python -m venv .venv }
        & $Python -m pip install --upgrade pip
        & $Python -m pip install -r requirements.txt
        Push-Location frontend
        npm install
        Pop-Location
        if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
    }
    "seed" {
        & $Python -m backend.seed.generate_all
        & $Python -m backend.seed.validate_seed
        & $Python -m mock_c4c.seed
    }
    "run" {
        Write-Host "Starting Mock C4C (8001), Backend (8000), and Frontend (5173)..."
        $c4c = Start-Process -FilePath $Python -ArgumentList @("-m", "uvicorn", "mock_c4c.app:app", "--host", "127.0.0.1", "--port", "8001") -PassThru -NoNewWindow
        $api = Start-Process -FilePath $Python -ArgumentList @("-m", "uvicorn", "backend.api.main:app", "--host", "127.0.0.1", "--port", "8000") -PassThru -NoNewWindow
        Push-Location frontend
        try {
            npm run dev
        } finally {
            Pop-Location
            if ($c4c -and !$c4c.HasExited) { Stop-Process -Id $c4c.Id -Force }
            if ($api -and !$api.HasExited) { Stop-Process -Id $api.Id -Force }
        }
    }
    "test" {
        & $Python -m pytest --cov=backend/agent --cov=backend/adapters --cov-report=term-missing
    }
    "eval" {
        & $Python -m backend.eval.runner @args
    }
    "purge" {
        & $Python -m backend.agent.purge_cli
    }
}
