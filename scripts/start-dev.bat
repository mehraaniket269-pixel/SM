@echo off
REM BondFlow Pro Development Startup Script for Windows

echo 🚀 Starting BondFlow Pro Development Environment...

REM Check if required tools are installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Node.js is required but not installed. Aborting.
    exit /b 1
)

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Python is required but not installed. Aborting.
    exit /b 1
)

where docker >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Docker is required but not installed. Aborting.
    exit /b 1
)

REM Start infrastructure services
echo 📦 Starting infrastructure services...
docker-compose up -d postgres redis

REM Wait for services to be ready
echo ⏳ Waiting for services to be ready...
timeout /t 10 /nobreak >nul

REM Install dependencies if not already installed
if not exist "node_modules" (
    echo 📥 Installing Node.js dependencies...
    npm install
)

if not exist "ai-services\venv" (
    echo 🐍 Setting up Python virtual environment...
    cd ai-services
    python -m venv venv
    call venv\Scripts\activate.bat
    pip install -r requirements.txt
    cd ..
)

if not exist "frontend\node_modules" (
    echo 🎨 Installing frontend dependencies...
    cd frontend
    npm install
    cd ..
)

echo ✅ BondFlow Pro development environment setup complete!
echo.
echo 📍 To start the services manually:
echo    • Backend API:  npm run dev
echo    • AI Services:  cd ai-services ^&^& python main.py
echo    • Frontend:     cd frontend ^&^& npm run dev
echo    • Blockchain:   npx hardhat node
echo.
echo 📚 API Documentation: http://localhost:3000/api/v1/docs
echo.

pause