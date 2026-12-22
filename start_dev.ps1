# Starts FoodRescue locally: FastAPI (8001), Django Channels (8000), React Vite (5173)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting FoodRescue services..." -ForegroundColor Green

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\ai_service'; if (Test-Path '.venv\Scripts\uvicorn.exe') { .\.venv\Scripts\uvicorn.exe main:app --reload --port 8001 } else { uvicorn main:app --reload --port 8001 }"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; if (Test-Path '.venv\Scripts\python.exe') { .\.venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000 } else { python manage.py runserver 0.0.0.0:8000 }"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"

Write-Host "All 3 servers launched!" -ForegroundColor Cyan
Write-Host "  React Frontend : http://localhost:5173"
Write-Host "  Django API     : http://localhost:8000/api/health/"
Write-Host "  FastAPI AI Docs: http://localhost:8001/docs"
