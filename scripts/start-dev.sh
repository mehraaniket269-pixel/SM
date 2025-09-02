#!/bin/bash

# BondFlow Pro Development Startup Script

echo "🚀 Starting BondFlow Pro Development Environment..."

# Check if required tools are installed
command -v node >/dev/null 2>&1 || { echo "❌ Node.js is required but not installed. Aborting." >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "❌ Python 3 is required but not installed. Aborting." >&2; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "❌ Docker is required but not installed. Aborting." >&2; exit 1; }

# Start infrastructure services
echo "📦 Starting infrastructure services..."
docker-compose up -d postgres redis

# Wait for services to be ready
echo "⏳ Waiting for services to be ready..."
sleep 10

# Install dependencies if not already installed
if [ ! -d "node_modules" ]; then
    echo "📥 Installing Node.js dependencies..."
    npm install
fi

if [ ! -d "ai-services/venv" ]; then
    echo "🐍 Setting up Python virtual environment..."
    cd ai-services
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    cd ..
fi

if [ ! -d "frontend/node_modules" ]; then
    echo "🎨 Installing frontend dependencies..."
    cd frontend
    npm install
    cd ..
fi

# Start local blockchain (Hardhat)
echo "⛓️  Starting local blockchain..."
npx hardhat node &
HARDHAT_PID=$!

# Wait for blockchain to start
sleep 5

# Deploy contracts
echo "📜 Deploying smart contracts..."
npx hardhat run scripts/deploy.ts --network localhost

# Start AI services
echo "🤖 Starting AI services..."
cd ai-services
source venv/bin/activate
python main.py &
AI_PID=$!
cd ..

# Start backend API
echo "🔧 Starting backend API..."
npm run dev &
API_PID=$!

# Start frontend
echo "🎨 Starting frontend..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

# Function to cleanup processes on exit
cleanup() {
    echo "🧹 Cleaning up processes..."
    kill $HARDHAT_PID $AI_PID $API_PID $FRONTEND_PID 2>/dev/null
    docker-compose down
    exit 0
}

# Set trap to cleanup on script exit
trap cleanup SIGINT SIGTERM

echo "✅ BondFlow Pro development environment is running!"
echo ""
echo "📍 Services:"
echo "   • Frontend:     http://localhost:3001"
echo "   • Backend API:  http://localhost:3000"
echo "   • AI Services:  http://localhost:8000"
echo "   • Blockchain:   http://localhost:8545"
echo ""
echo "📚 API Documentation: http://localhost:3000/api/v1/docs"
echo ""
echo "Press Ctrl+C to stop all services"

# Wait for user interrupt
wait