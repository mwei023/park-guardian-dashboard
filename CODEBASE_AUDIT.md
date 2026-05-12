# Complete Codebase Audit - Files to Remove

**Generated**: May 6, 2026  
**Purpose**: Identify and list all duplicate, unused, and redundant files

---

## SUMMARY

- **Total Unused UI Components**: 25+ files
- **Unused Root-Level Files**: 12 files  
- **Redundant Documentation**: 5 files
- **One-Time-Use Scripts**: 3 files
- **Duplicate/Template Config**: 3 files
- **Total Removable Files**: ~50+ files

---

## 📦 FRONTEND - UI COMPONENTS TO REMOVE (25 files)

### Completely Unused (Never Imported)
```
frontend/src/components/ui/accordion.tsx
frontend/src/components/ui/alert.tsx
frontend/src/components/ui/aspect-ratio.tsx
frontend/src/components/ui/avatar.tsx
frontend/src/components/ui/breadcrumb.tsx
frontend/src/components/ui/chart.tsx (303 lines, complex, unused)
frontend/src/components/ui/checkbox.tsx
frontend/src/components/ui/collapsible.tsx
frontend/src/components/ui/context-menu.tsx (178 lines)
frontend/src/components/ui/drawer.tsx
frontend/src/components/ui/dropdown-menu.tsx (179 lines)
frontend/src/components/ui/hover-card.tsx
frontend/src/components/ui/input-otp.tsx
frontend/src/components/ui/menubar.tsx
frontend/src/components/ui/navigation-menu.tsx
frontend/src/components/ui/pagination.tsx (uses button, but pagination never used)
frontend/src/components/ui/popover.tsx
frontend/src/components/ui/progress.tsx
frontend/src/components/ui/radio-group.tsx
frontend/src/components/ui/resizable.tsx
frontend/src/components/ui/select.tsx
frontend/src/components/ui/sonner.tsx (Alternative toast, has unused dependency: next-themes)
frontend/src/components/ui/switch.tsx
frontend/src/components/ui/table.tsx
frontend/src/components/ui/tabs.tsx
frontend/src/components/ui/textarea.tsx
```

### Actually Used (Keep These)
```
✅ frontend/src/components/ui/alert-dialog.tsx (uses button)
✅ frontend/src/components/ui/badge.tsx (used in StatsHeader, AlertsSidebar)
✅ frontend/src/components/ui/button.tsx (core component)
✅ frontend/src/components/ui/calendar.tsx (uses button)
✅ frontend/src/components/ui/card.tsx (utility)
✅ frontend/src/components/ui/carousel.tsx (uses button)
✅ frontend/src/components/ui/command.tsx (uses dialog)
✅ frontend/src/components/ui/dialog.tsx (used by command, sidebar)
✅ frontend/src/components/ui/form.tsx (form utility)
✅ frontend/src/components/ui/input.tsx (used by sidebar)
✅ frontend/src/components/ui/label.tsx (used by form)
✅ frontend/src/components/ui/scroll-area.tsx (used in dashboard components)
✅ frontend/src/components/ui/separator.tsx (used by sidebar)
✅ frontend/src/components/ui/sheet.tsx (used by sidebar)
✅ frontend/src/components/ui/skeleton.tsx (minimal, used by sidebar)
✅ frontend/src/components/ui/toast.tsx (used by toaster)
✅ frontend/src/components/ui/toaster.tsx (active notification system)
✅ frontend/src/components/ui/toggle.tsx (used by toggle-group)
✅ frontend/src/components/ui/toggle-group.tsx (uses toggle)
✅ frontend/src/components/ui/tooltip.tsx (used by sidebar)
✅ frontend/src/components/ui/use-toast.ts (minimal export, used in LiveMap)
```

---

## 🗂️ ROOT LEVEL - DOCUMENTATION & CONFIG TO REMOVE

### Redundant/Outdated Documentation
```
BOUNDARY_INTEGRATION.md          (Detailed boundary integration notes - technical archive)
BOUNDARY_INTEGRATION_QUICK_REF.md (Summary of above - redundant)
IMPLEMENTATION_COMPLETE.md       (Status document from earlier phase)
TODO.md                          (Outdated task list - project complete)
README-SETUP.md                  (Duplicate setup instructions - see README.md instead)
terrapath_user_journey_plan.html (Original planning artifact - no longer needed)
```

### One-Time-Use Conversion Scripts
```
convert_to_wgs84.py              (Coordinate conversion - used once during setup)
convert-geojson.py               (GeoJSON processing - used once)
convert-geojson-to-ts.py         (Data transformation - used once)
output_wgs84/                    (Generated output folder - can be deleted)
```

### Template/Example Configuration Files
```
.env.example                     (Template - actual .env already exists)
playwright.config.ts             (E2E testing config - not used in project)
playwright-fixture.ts            (Playwright fixture - not used)
```

### Root Vite/Config Files (Duplicates)
```
vite.config.ts                   (Root config - frontend/ already has vite.config.ts)
tailwind.config.ts               (Root config - frontend/ already has tailwind.config.ts)
postcss.config.js                (Root config - frontend/ already has postcss.config.js)
tsconfig.app.json                (Root config - frontend/ already has tsconfig.app.json)
tsconfig.json                    (Root config - frontend/ has better config)
tsconfig.node.json               (Root config - not needed)
eslint.config.js                 (Root config - frontend has linting)
components.json                  (shadcn/ui config in root - unnecessary duplicate)
```

### Root Package Files
```
package-lock.json                (If using bun, this is redundant - bun.lockb is primary)
bun.lock                         (Incomplete lock file - bun.lockb is the actual one)
```

---

## 🔧 BACKEND - UNUSED FILES

### Unused Library Functions in src/lib/
```
backend/src/lib/geoUtils.ts     (GPS jitter buffering, breach detection - not actively used)
backend/src/lib/routeGeofence.ts (Route deviation detection - not actively used in current API)
```

### MQTT Integration (Currently Mock-Based)
```
mock-device/simulator.js        (Mock MQTT device - not integrated into main flow)
mosquitto/config/mosquitto.config (MQTT broker config - backend doesn't require it for testing)
```

---

## 🧪 FRONTEND - TEST & DEBUG FILES

### Minimal/Placeholder Tests
```
frontend/src/test/example.test.ts      (Placeholder test - not real tests)
frontend/src/test/setup.ts             (Test setup - minimal, but can be removed if not running tests)
```

### Unused Hook
```
frontend/src/hooks/use-mobile.tsx      (Mobile detection hook - never imported anywhere)
```

### Unused UI Component
```
frontend/src/components/NavLink.tsx    (Navigation utility - not used in app)
```

---

## 📄 FRONTEND - UNUSED CONFIG

### Duplicate/Unnecessary Configs
```
frontend/vitest.config.ts              (Vitest config - not running vitest in project)
frontend/src/vite-env.d.ts             (Type declarations - mostly unnecessary)
```

---

## 🔄 INFRASTRUCTURE - REDUNDANT SETUP

### Duplicate Setup Instructions
```
setup.sh                         (Manual setup script - Docker Compose is the standard)
README-SETUP.md                  (Duplicate of README.md setup section)
```

### Docker/Compose
```
mosquitto/                       (MQTT services - not required for current dev flow)
mock-device/                     (Mock simulator - not used, using dashboard mock data instead)
```

---

## 📊 FILE COUNT BREAKDOWN

| Category | Count | Status |
|----------|-------|--------|
| UI Components (unused) | 25 | ❌ REMOVE |
| Root Documentation | 6 | ❌ REMOVE |
| Conversion Scripts | 3 | ❌ REMOVE |
| Config Files (duplicate) | 9 | ❌ REMOVE |
| Backend Unused | 4 | ❌ REMOVE |
| Frontend Unused | 4 | ❌ REMOVE |
| **Total Removable** | **~50** | |

---

## ✅ CORE FILES TO KEEP (Essential for System)

### Frontend - Critical
```
✅ src/App.tsx                          (Main router)
✅ src/main.tsx                         (Entry point)
✅ src/contexts/AuthContext.tsx         (Authentication)
✅ src/contexts/DashboardContext.tsx    (State management)
✅ src/contexts/ProtectedRoute.tsx      (Route protection)
✅ src/pages/Landing.tsx                (Public landing)
✅ src/pages/Login.tsx                  (Auth page)
✅ src/pages/Register.tsx               (Auth page)
✅ src/pages/VerifyEmail.tsx            (Auth page)
✅ src/pages/ForgotPassword.tsx         (Auth page)
✅ src/pages/PendingApproval.tsx        (Auth page)
✅ src/pages/Index.tsx                  (Main dashboard)
✅ src/pages/NotFound.tsx               (404 page)
✅ src/pages/admin/*                    (All admin pages)
✅ src/pages/driver/*                   (Driver mobile)
✅ src/components/dashboard/*           (Core dashboard)
✅ src/data/mockData.ts                 (Mock vehicle data)
✅ src/data/parkBoundary.ts             (Park geofence)
✅ src/data/geoData/accurate.ts         (GeoJSON loading)
✅ src/lib/boundaryUtils.ts             (Geofence math)
✅ src/lib/timeUtils.ts                 (Time helpers)
✅ src/types/dashboard.ts               (TypeScript types)
✅ src/index.css                        (Global styles)
✅ src/App.css                          (App styles)
✅ package.json                         (Dependencies)
✅ vite.config.ts                       (Build config)
✅ tsconfig.app.json                    (TypeScript config)
✅ index.html                           (HTML entry)
```

### Backend - Critical
```
✅ src/index.ts                         (Express server + routes)
✅ src/auth.ts                          (Authentication service)
✅ src/mqtt.ts                          (MQTT integration)
✅ migrations/*                         (Database schema)
✅ package.json                         (Dependencies)
✅ tsconfig.json                        (TypeScript config)
✅ Dockerfile                           (Container config)
```

### Root - Critical
```
✅ docker-compose.yml                   (Full stack orchestration)
✅ .env                                 (Runtime configuration)
✅ README.md                            (Main documentation)
✅ package.json                         (Root meta)
✅ bun.lockb                            (Lock file)
```

### Data - Critical
```
✅ frontend/public/geoData/*.geojson    (Map layers)
```

---

## 🎯 RECOMMENDED CLEANUP ORDER

### Phase 1: Remove Unused UI Components (Saves ~800KB)
```bash
rm -rf frontend/src/components/ui/{accordion,alert,aspect-ratio,avatar,breadcrumb,chart,checkbox,collapsible,context-menu,drawer,dropdown-menu,hover-card,input-otp,menubar,navigation-menu,pagination,popover,progress,radio-group,resizable,select,sonner,switch,table,tabs,textarea}.tsx
```

### Phase 2: Remove Root-Level Documentation & Templates
```bash
rm BOUNDARY_INTEGRATION.md BOUNDARY_INTEGRATION_QUICK_REF.md IMPLEMENTATION_COMPLETE.md TODO.md README-SETUP.md terrapath_user_journey_plan.html .env.example playwright.* convert*.py
rm -rf output_wgs84/
```

### Phase 3: Remove Duplicate Root Configs
```bash
rm vite.config.ts tailwind.config.ts postcss.config.js tsconfig.node.json components.json package-lock.json bun.lock eslint.config.js
```

### Phase 4: Remove Unused Frontend Files
```bash
rm frontend/src/test/example.test.ts frontend/src/hooks/use-mobile.tsx frontend/src/components/NavLink.tsx frontend/vitest.config.ts
```

### Phase 5: Remove Setup/Infrastructure (Optional - keep if helpful for new devs)
```bash
rm setup.sh
rm -rf mock-device/ mosquitto/
```

### Phase 6: Cleanup Backend Unused Components (Optional - keep as reference)
```bash
# Keep backend/src/lib/ for potential future enhancements - not breaking anything
```

---

## 📝 NOTES

1. **Unused UI Components** are generated by shadcn/cli and most projects don't use all of them. Removing saves bundle size.

2. **Root Config Files** are duplicated - frontend/ has its own Vite, Tailwind, PostCSS, TypeScript configs which are the actual active ones.

3. **Mock/MQTT Infrastructure** - Currently using mock data in DashboardContext instead of real MQTT. Can be removed if not planning to integrate real device tracking.

4. **Conversion Scripts** were one-time use during GeoJSON setup. The converted data already exists in `frontend/public/geoData/`.

5. **Documentation** - The main README.md contains all necessary setup and architecture info. Older docs are historical record.

6. **After Cleanup**: The codebase will be ~50-60% smaller with only essential files remaining.

