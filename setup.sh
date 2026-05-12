#!/bin/bash

# TerraPath Complete Setup Script
# This script sets up and starts the entire application stack

set -e

echo "🌍 TerraPath Dashboard - Complete Setup"
echo "======================================"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 1. Check requirements
echo -e "${YELLOW}[1/6]${NC} Checking system requirements..."

if ! command -v docker &> /dev/null; then
  echo -e "${RED}Docker not found. Please install Docker.${NC}"
  exit 1
fi

if ! command -v docker compose &> /dev/null; then
  echo -e "${RED}Docker Compose not found. Please install Docker Compose.${NC}"
  exit 1
fi

echo -e "${GREEN}✓${NC} Docker and Docker Compose found"

# 2. Start infrastructure
echo -e "${YELLOW}[2/6]${NC} Starting infrastructure (PostgreSQL, Redis, MQTT, Tile38)..."

cd /home/mwei/park-guardian-dashboard

docker compose up -d postgres redis tile38 mosquitto

echo -e "${GREEN}✓${NC} Infrastructure started"

# 3. Wait for PostgreSQL
echo -e "${YELLOW}[3/6]${NC} Waiting for PostgreSQL to be ready..."

POSTGRES_READY=0
for i in {1..30}; do
  if docker exec postgres pg_isready -U postgres &>/dev/null; then
    POSTGRES_READY=1
    break
  fi
  echo "  Attempt $i/30..."
  sleep 2
done

if [ $POSTGRES_READY -eq 0 ]; then
  echo -e "${RED}PostgreSQL failed to start${NC}"
  exit 1
fi

echo -e "${GREEN}✓${NC} PostgreSQL is ready"

# 4. Run migrations
echo -e "${YELLOW}[4/6]${NC} Running database migrations..."

# Run all SQL migration files in order
for migration in /home/mwei/park-guardian-dashboard/backend/migrations/*.sql; do
  echo "  Running $(basename $migration)..."
  docker exec -i postgres psql -U postgres -d parksafe < "$migration"
done

echo -e "${GREEN}✓${NC} Migrations completed"

# 5. Install dependencies
echo -e "${YELLOW}[5/6]${NC} Installing Node.js dependencies..."

cd /home/mwei/park-guardian-dashboard/backend
if [ -f "package.json" ]; then
  npm install --silent
fi

cd /home/mwei/park-guardian-dashboard/frontend
if [ -f "package.json" ]; then
  npm install --silent
fi

echo -e "${GREEN}✓${NC} Dependencies installed"

# 6. Start services
echo -e "${YELLOW}[6/6]${NC} Starting backend and frontend services..."

cd /home/mwei/park-guardian-dashboard

# Start backend dev server in background
echo "  Starting backend..."
cd backend
npm run dev > /tmp/backend.log 2>&1 &
BACKEND_PID=$!
echo "  Backend started (PID: $BACKEND_PID)"

# Start frontend dev server in background
echo "  Starting frontend..."
cd ../frontend
npm run dev > /tmp/frontend.log 2>&1 &
FRONTEND_PID=$!
echo "  Frontend started (PID: $FRONTEND_PID)"

echo ""
echo -e "${GREEN}✓ Setup Complete!${NC}"
echo ""
echo "🎯 TerraPath Dashboard is now running:"
echo ""
echo "  Frontend:  http://localhost:5173"
echo "  Backend:   http://localhost:3001"
echo "  API Health: http://localhost:3001/api/health"
echo ""
echo "📚 Database:"
echo "  Host: localhost"
echo "  Port: 5434"
echo "  Database: parksafe"
echo "  User: postgres"
echo "  Password: parksafe123"
echo ""
echo "🧊 Other Services:"
echo "  Redis:     localhost:6379"
echo "  MQTT:      localhost:1883"
echo "  Tile38:    localhost:9851"
echo ""
echo "👤 Demo Credentials:"
echo "  Email:    admin@terrapath.local"
echo "  Password: Admin@123456"
echo "  Role:     Admin"
echo ""
echo "📋 Useful Commands:"
echo "  View logs:     docker compose logs -f"
echo "  Stop services: docker compose down"
echo "  Reset DB:      docker compose down -v"
echo ""

# Keep script running
echo -e "${YELLOW}Press Ctrl+C to stop all services${NC}"
wait $BACKEND_PID $FRONTEND_PID
