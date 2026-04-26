# ParkSafe Vehicle Geofencing Dashboard

## 📋 Overview

ParkSafe is a real-time fleet tracking and geofencing system designed for park ranger vehicles. It provides live vehicle positioning, geofence breach alerts, emergency SOS handling, and comprehensive dashboard visualization with historical data tracking.

**Demo Park Location**: Maasai Mara National Reserve, Kenya (coordinates: ~35.2°E, 1.5°S)

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (React)                        │
│  - Real-time map visualization (Leaflet)                    │
│  - Live vehicle tracking & alerts dashboard                 │
│  - Mock data simulator for testing                          │
└────────────────┬────────────────────────────┬────────────────┘
                 │                            │
               WebSocket                   REST API
                 │                            │
        ┌────────▼────────────────────────────▼─────────┐
        │     Backend (Node.js + Express/Socket.io)     │
        │  - Real-time position updates via WebSocket   │
        │  - Geofence breach detection                  │
        │  - REST API endpoints                         │
        └────────┬──────────────┬──────────────┬────────┘
                 │              │              │
              MQTT             SQL          Geospatial
                 │              │              │
        ┌────────▼─┐  ┌────────▼────┐  ┌────────▼──────┐
        │ Mosquitto│  │ PostgreSQL   │  │ Tile38        │
        │ (MQTT)   │  │ + PostGIS    │  │ (Geospatial)  │
        │          │  │              │  │               │
        │ MQTT     │  │ - vehicles   │  │ - Fleet index │
        │ Broker   │  │ - positions  │  │ - Geofence    │
        │          │  │ - alerts     │  │ - Queries     │
        └────────┬─┘  └────────┬─────┘  └───────────────┘
                 │             │
        ┌────────▼─────────────▼──────┐
        │   Mock Device Simulator    │
        │  (simulates vehicle MQTT)  │
        └────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- **Node.js** ≥18 and npm/yarn
- **Docker** & Docker Compose (for production/containers)
- **Bun** (optional, for faster builds) - already configured

### Local Development (without Docker)

1. **Clone and install**:
   ```bash
   git clone <repo-url>
   cd park-guardian-dashboard
   npm install
   ```

2. **Set environment variables** (copy from .env.example):
   ```bash
   cp .env.example .env
   # Edit .env if needed (defaults work for local dev)
   ```

3. **Start MySQL services** (required for backend):
   - **PostgreSQL**: `docker run -d --name postgres -p 5434:5432 -e POSTGRES_PASSWORD=parksafe123 -e POSTGRES_DB=parksafe postgis/postgis`
   - **Tile38**: `docker run -d --name tile38 -p 9851:9851 tile38/tile38`
   - **Mosquitto**: `docker run -d --name mosquitto -p 1883:1883 eclipse-mosquitto`
   - **Redis**: `docker run -d --name redis -p 6379:6379 redis:7-alpine`

4. **Apply database migrations**:
   ```bash
   # Using psql
   psql -h localhost -U postgres -d parksafe -f backend/migrations/001-init.sql
   ```

5. **Start services**:
   ```bash
   # Backend (terminal 1)
   cd backend
   npm run dev

   # Frontend (terminal 2)
   cd frontend
   npm run dev

   # Mock device simulator (terminal 3, optional)
   node mock-device/simulator.js
   ```

6. **Open dashboard**:
   - **Frontend**: http://localhost:5173
   - **Backend API**: http://localhost:3001/api/health

### Docker Compose (Full Stack)

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop all services
docker-compose down

# Stop and remove volumes
docker-compose down -v
```

**Services**:
- Frontend: http://localhost:8080
- Backend API: http://localhost:3001
- PostgreSQL: localhost:5434 (user: postgres, password: parksafe123)
- Tile38: localhost:9851
- Mosquitto: localhost:1883
- Redis: localhost:6379

## 📚 API Reference

### REST Endpoints

```bash
# Health check
GET /api/health
# Response: { "status": "ok", "timestamp": "2026-04-26T10:30:00Z" }

# List all vehicles
GET /api/vehicles
# Response: [{ "tracker_id": "TRK001", "name": "Ranger Alpha", "status": "normal" }, ...]

# Get recent alerts
GET /api/alerts
# Response: [{ "id": 1, "vehicle_id": 1, "type": "geofence_breach", "severity": "high", ... }, ...]
```

### WebSocket Events

```typescript
// Client → Server
socket.emit('sos', { vehicleId: string, lat: number, lng: number });

// Server → Client
socket.on('position_update', { vehicleId, lat, lng, speed, heading, timestamp });
socket.on('alert', { vehicleId, lat, lng, message, timestamp });
socket.on('sos_alert', { vehicleId, lat, lng, message });
```

## 🎯 Key Features

### ✅ Implemented
- Real-time vehicle position tracking via MQTT
- WebSocket live updates to dashboard
- Geofence breach detection using Tile38
- Alert system (SOS, geofence, speed, maintenance)
- PostgreSQL + PostGIS for spatial queries
- Mock data simulator for testing

### 📋 Configuration

#### Environment Variables (.env)
```env
# Database
DB_HOST=postgres                    # PostgreSQL host
DB_PORT=5432                        # PostgreSQL port
DB_USER=postgres                    # DB user
DB_PASSWORD=parksafe123             # DB password
DB_NAME=parksafe                    # DB name

# Tile38 Geospatial Database
TILE38_HOST=tile38                  # Tile38 host
TILE38_PORT=9851                    # Tile38 port

# MQTT
MQTT_BROKER=mqtt://mosquitto:1883   # MQTT broker URL

# Backend
SOCKET_PORT=3001                    # Backend port
NODE_ENV=development                # Node environment

# Frontend
VITE_BACKEND_URL=http://localhost:3001  # Backend endpoint for frontend
```

## 🗂️ Project Structure

```
park-guardian-dashboard/
├── backend/
│   ├── src/
│   │   ├── index.ts              # Express + Socket.io setup
│   │   └── mqtt.ts               # MQTT client & handlers
│   ├── migrations/
│   │   └── 001-init.sql          # Database schema
│   ├── Dockerfile                # Backend container config
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx               # Main app + map
│   │   ├── components/           # React components
│   │   │   └── dashboard/
│   │   │       ├── LiveMap.tsx   # Map with GeoJSON
│   │   │       └── ...
│   │   ├── contexts/
│   │   │   └── DashboardContext.tsx  # Global state
│   │   ├── data/
│   │   │   ├── mockData.ts       # Mock vehicles/alerts
│   │   │   └── geoData/          # GeoJSON map layers
│   │   └── types/
│   │       └── dashboard.ts      # TypeScript interfaces
│   ├── package.json
│   └── vite.config.ts
│
├── mock-device/
│   └── simulator.js              # MQTT vehicle simulator
│
├── mosquitto/
│   └── config/
│       └── mosquitto.config      # MQTT broker config
│
├── docker-compose.yml            # Full stack config
├── .env                          # Environment variables
├── .env.example                  # Template
├── package.json                  # Root meta scripts
└── tsconfig.json                 # Root TypeScript config
```

## 🔧 Development

### Available Scripts

```bash
# Frontend
cd frontend
npm run dev           # Start dev server (hot reload) on :5173
npm run build         # Production build
npm run preview       # Serve production build
npm run test          # Run tests
npm run test:watch    # Watch mode testing

# Backend
cd backend
npm run dev           # Start with ts-node (watches changes)
npm run build         # Compile TypeScript to dist/
npm start             # Run compiled JS

# Root
npm run lint          # ESLint all TypeScript files
npm run dev           # Start both frontend & backend (requires concurrently)
```

### Database Migrations

```bash
# Run migrations manually
psql -h localhost -U postgres -d parksafe -f backend/migrations/001-init.sql

# Inside container
docker exec postgres psql -U postgres -d parksafe -f /docker-entrypoint-initdb.d/001-init.sql
```

### Mock Device Testing

```bash
# Start mock vehicle simulator (publishes to MQTT)
node mock-device/simulator.js

# Simulate geofence breach manually
# Edit simulator.js line with: lat = -1.2800; lng = 36.8300; // Outside bounds
```

## 📊 Database Schema

### vehicles
- `id`: Primary key
- `tracker_id`: Vehicle MQTT identifier (unique)
- `name`: Display name
- `status`: normal | warning | alert
- `vehicle_type`: Jeep, Truck, ATV, Ambulance, etc.
- `driver_name`: Current driver

### vehicle_positions
- `vehicle_id`: Foreign key to vehicles
- `lat`, `lng`: DECIMAL coordinates
- `speed`, `heading`: Movement data
- `timestamp`: When position was recorded
- `geom`: PostGIS point geometry (auto-synced)

### alerts
- `vehicle_id`: Foreign key
- `type`: geofence_breach | sos | speed | maintenance | warning
- `severity`: critical | high | medium | low
- `message`: Alert description
- `is_resolved`, `acknowledged`: Status flags
- `created_at`, `resolved_at`: Timestamps

### geofences
- `name`, `description`: Metadata
- `geom`: PostGIS polygon geometry (boundaries saved here)
- `is_active`: Enable/disable checks

## 🐛 Troubleshooting

### "Cannot find tsconfig.app.json"
Fixed: Added `baseUrl` to root `tsconfig.json` and corrected path aliases.

### Frontend cannot connect to backend
- Check `VITE_BACKEND_URL` environment variable
- Ensure backend is running on correct port (default: 3001)
- Check CORS settings in backend (currently `"*"`)

### No vehicle positions appearing on map
- Verify mock device simulator is running
- Check MQTT connection: `mosquitto_sub -h localhost -t 'park/vehicles/+/location'`
- Verify PostgreSQL migration ran successfully

### Geofence detection not working
- Check Tile38 service is running: `redis-cli -p 9851 PING`
- Verify geofence was initialized: `redis-cli -p 9851 OBJECTS fences`

## 📦 Dependencies

### Frontend
- React 18 + TypeScript
- Vite (build tool)
- Leaflet + react-leaflet (mapping)
- shadcn-ui (component library)
- Tailwind CSS (styling)
- Socket.io-client (real-time)
- React Router (navigation)

### Backend
- Express (HTTP framework)
- Socket.io (WebSocket)
- MQTT (protocol for vehicles)
- PostgreSQL + pg (SQL database)
- PostGIS (spatial queries)
- Tile38 + ioredis (geospatial indexing)
- TypeScript (type safety)

## 🚨 Security Notes

⚠️ **Do NOT use in production without:**
- Changing all default passwords (see `.env`)
- Implementing authentication/authorization
- Setting CORS restrictions (currently `origin: '*'`)
- Using MQTT auth/TLS encryption
- Running HTTPS (not HTTP)
- Securing environment variables
- Rate limiting on API endpoints

## 📝 License

[Your License Here]

## 🤝 Contributing

1. Create feature branch: `git checkout -b feature/your-feature`
2. Commit changes: `git commit -am 'Add feature'`
3. Push to branch: `git push origin feature/your-feature`
4. Create Pull Request

## 📞 Support

For issues or questions:
- Check [Issues](https://github.com/mwei023/park-guardian-dashboard/issues)
- Review this README thoroughly
- Check troubleshooting section
- Review backend logs: `docker-compose logs backend`
- Review frontend console (DevTools)
