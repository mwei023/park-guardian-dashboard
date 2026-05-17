import express, { Request, Response, NextFunction } from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

import { Pool } from 'pg';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
//import { loadGeofencesFromDb } from './mqtt';

import { AuthService } from './auth';
import {
  initMqttClient,
  loadGeofencesFromDb,
  loadRuntimeSettings,
  getRuntimeSettings,
  applyRuntimeSettings,
  RuntimeSystemSettings,
} from './mqtt';





dotenv.config();

// Prevent ioredis/tile38 connection failures from killing the auth server.
// This is intentionally narrow-scoped to the error we’re seeing in logs.
process.on('uncaughtException', (err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('ioredis') || msg.includes('ENOTFOUND') || msg.includes('tile38')) {
    console.warn('⚠️ Swallowed uncaughtException (continuing):', msg);
    return;
  }
  // For other exceptions, preserve crash behavior.
  throw err;
});

process.on('unhandledRejection', (reason: unknown) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  if (msg.includes('ioredis') || msg.includes('ENOTFOUND') || msg.includes('tile38')) {
    console.warn('⚠️ Swallowed unhandledRejection (continuing):', msg);
    return;
  }
  throw reason;
});

const app = express();

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
    credentials: true,
  },
});


app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,
}));
app.use(express.json());

// ==================== CONFIGURATION ====================
const TILE38_HOST = process.env.TILE38_HOST || '127.0.0.1';
const TILE38_PORT = parseInt(process.env.TILE38_PORT || '9851');
const MQTT_URL = process.env.MQTT_URL || 'process.env.MQTT_BROKER!';
const DB_URL =
  process.env.DATABASE_URL ||
  `postgresql://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`;
const PORT = parseInt(process.env.SOCKET_PORT || '3001');
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// ==================== DATABASE & SERVICES ====================
const pgPool = new Pool({ connectionString: DB_URL, max: 10 });



const authService = new AuthService(pgPool);

// ==================== MIDDLEWARE ====================
/**
 * Authenticate JWT + check if user is approved.
 * Sets req.user with full user object.
 */
interface AuthenticatedRequest extends Request { user?: any }

const authenticate = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = authService.verifyToken(token); // expects { userId, role, ... }
    const user = await authService.getUserById(decoded.userId);

    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    if (!user.isApproved) {
      return res.status(403).json({ error: 'Account not approved by admin' });
    }

    req.user = user;
    next();
  } catch (err: any) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Role-based authorization (must be used after authenticate)
 */
const requireRole = (roles: string[]) => (req: any, res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

// ==================== AUTH ROUTES ====================
app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, phone, password, role = 'ranger', parkId } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const user = await authService.register(fullName, email, phone || '', password, role, parkId);
    res.status(201).json({
      message: 'Registration successful. Please verify your email.',
      user,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Missing credentials' });
    }

    const result = await authService.login(email, password);

    // Check approval status (from the missing snippet)
    if (!result.user.isApproved) {
      return res.status(403).json({
        error: 'Account pending approval',
        requiresApproval: true,
      });
    }

    res.json(result);
  } catch (err: any) {
    res.status(401).json({ error: err.message });
  }
});

app.post('/api/auth/verify-email', async (req, res) => {
  try {
    const { email, token } = req.body;
    if (!email || !token) {
      return res.status(400).json({ error: 'Missing email or token' });
    }

    const verified = await authService.verifyEmail(email, token);
    if (!verified) {
      return res.status(400).json({ error: 'Invalid or expired verification token' });
    }
    res.json({ message: 'Email verified successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/resend-verification', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });

    const token = await authService.resendVerificationToken(email);
    res.json({ message: 'Verification token sent', token });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });

    const token = await authService.requestPasswordReset(email);
    // In production: send email with reset link
    res.json({ message: 'Password reset link sent to email', token });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;
    if (!email || !token || !newPassword) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const success = await authService.resetPassword(email, token, newPassword);
    if (!success) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }
    res.json({ message: 'Password reset successful' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/refresh', (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ error: 'Refresh token required' });

    const tokens = authService.refreshAccessToken(refreshToken);
    res.json(tokens);
  } catch (err: any) {
    res.status(401).json({ error: err.message });
  }
});

app.get('/api/auth/me', authenticate, (req: any, res) => {
  res.json(req.user);
});

// ==================== USER MANAGEMENT (Admin) ====================
app.get(
  '/api/users',
  authenticate,
  requireRole(['admin', 'warden']),
  async (req: any, res) => {
    try {
      const { role, isApproved } = req.query;
      const filters: any = {};
      if (role) filters.role = role;
      if (isApproved !== undefined) filters.isApproved = isApproved === 'true';

      const users = await authService.listUsers(undefined, filters);
      res.json(users);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.patch(
  '/api/users/:userId/approve',
  authenticate,
  requireRole(['admin']),
  async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { approved } = req.body;

      const success = await authService.approveUser(userId, approved);
      if (!success) return res.status(404).json({ error: 'User not found' });

      res.json({ message: approved ? 'User approved' : 'User approval revoked' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.patch(
  '/api/users/:userId/role',
  authenticate,
  requireRole(['admin']),
  async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { role } = req.body;

      const success = await authService.changeUserRole(userId, role);
      if (!success) return res.status(404).json({ error: 'User not found' });

      res.json({ message: 'User role updated' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.patch(
  '/api/users/:userId/suspend',
  authenticate,
  requireRole(['admin']),
  async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { suspended } = req.body;

      const success = await authService.suspendUser(userId, suspended);
      if (!success) return res.status(404).json({ error: 'User not found' });

      res.json({ message: suspended ? 'User suspended' : 'User reactivated' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

// ==================== FLEET MANAGEMENT ====================
app.get('/api/vehicles', async (req, res) => {
  const r = await pgPool.query('SELECT * FROM vehicles ORDER BY name');
  res.json(r.rows);
});

app.post(
  '/api/vehicles',
  authenticate,
  requireRole(['admin', 'warden']),
  async (req: any, res) => {
    try {
      const { trackerId, name, vehicleType, driverId, colour } = req.body;
      const result = await pgPool.query(
        `INSERT INTO vehicles (tracker_id, name, vehicle_type, driver_id, colour) 
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [trackerId, name, vehicleType, driverId || null, colour]
      );
      res.status(201).json(result.rows[0]);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// ==================== DRIVER MESSAGES (Inbox) ====================

app.get(
  '/api/driver-messages',
  authenticate,
  requireRole(['driver']),
  async (req: any, res) => {
    try {
      const userId = req.user.id;
      const result = await pgPool.query(
        `SELECT id, user_id as "userId", vehicle_id as "vehicleId", title, message, type, priority, is_read as "isRead", action_url as "actionUrl", created_at as "createdAt" 
         FROM notifications 
         WHERE user_id = $1 
         ORDER BY created_at DESC 
         LIMIT 50`,
        [userId]
      );
      res.json(result.rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.patch(
  '/api/driver-messages/:id/read',
  authenticate,
  requireRole(['driver']),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const result = await pgPool.query(
        `UPDATE notifications 
         SET is_read = true 
         WHERE id = $1 AND user_id = $2 
         RETURNING id, user_id as "userId", vehicle_id as "vehicleId", title, message, type, priority, is_read as "isRead", action_url as "actionUrl", created_at as "createdAt"`,
        [id, userId]
      );

      if (!result.rows.length) return res.status(404).json({ error: 'Message not found' });
      res.json(result.rows[0]);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.post(
  '/api/driver-messages/send',
  authenticate,
  requireRole(['admin', 'warden', 'ranger']),
  async (req: any, res) => {
    try {
      const { driverId, vehicleId, title, message, type = 'message', priority = 'normal', actionUrl } = req.body;

      if (!driverId || !message) {
        return res.status(400).json({ error: 'driverId and message are required' });
      }

      // Persist
      const insert = await pgPool.query(
        `INSERT INTO notifications (user_id, vehicle_id, title, message, type, priority, action_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, user_id as "userId", vehicle_id as "vehicleId", title, message, type, priority, is_read as "isRead", action_url as "actionUrl", created_at as "createdAt"`,
        [driverId, vehicleId || null, title || 'Driver notification', message, type, priority, actionUrl || null]
      );

      const notification = insert.rows[0];

      // Publish via MQTT (topic convention)
      // mqtt publish is implemented inside backend/src/mqtt.ts via exported publish function.
      // To keep this edit localized, we emit a socket event for now; mqtt publish is added in mqtt.ts next.
      io.emit('driver_message', {
        ...notification,
        driverId,
      });

      res.status(201).json({ success: true, notification });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

// ==================== ALERTS & SOS ====================
app.get('/api/alerts', async (req, res) => {
  const r = await pgPool.query('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 50');
  res.json(r.rows);
});

app.post('/api/sos', async (req, res) => {
  try {
    const { trackerId, message } = req.body;
    const veh = await pgPool.query('SELECT id FROM vehicles WHERE tracker_id = $1', [trackerId]);
    if (!veh.rows.length) return res.status(404).json({ error: 'Vehicle not found' });

    const alertRes = await pgPool.query(
      `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved) 
       VALUES ($1, $2, $3, $4, false) 
       RETURNING id, vehicle_id as "vehicleId", type, message, severity, created_at as "timestamp"`,
      [veh.rows[0].id, 'sos', message || 'SOS Emergency', 'critical']
    );

    const alert: any = alertRes.rows[0];
    io.emit('alert', alert);
    res.json({ success: true, alert });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.patch(
  '/api/alerts/:alertId/acknowledge',
  authenticate,
  async (req: any, res) => {
    try {
      const { alertId } = req.params;
      const result = await pgPool.query(
        `UPDATE alerts SET acknowledged = true WHERE id = $1 RETURNING *`,
        [alertId]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Alert not found' });
      res.json(result.rows[0]);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

// ==================== GEOFENCES ====================
app.get('/api/geofences', async (req, res) => {
  const r = await pgPool.query('SELECT * FROM geofences WHERE is_active = true');
  res.json(r.rows);
});

app.post(
  '/api/geofences',
  authenticate,
  requireRole(['admin', 'warden']),
  async (req: any, res) => {
    try {
      const { name, fenceType, description } = req.body;
      const result = await pgPool.query(
        `INSERT INTO geofences (name, fence_type, description) 
         VALUES ($1, $2, $3)
         RETURNING *`,
        [name, fenceType, description]
      );
      res.status(201).json(result.rows[0]);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// ==================== AUDIT LOGS ====================
app.get(
  '/api/audit-logs',
  authenticate,
  requireRole(['admin']),
  async (req: any, res) => {
    try {
      const result = await pgPool.query(
        `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`
      );
      res.json(result.rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

// ==================== REPORTS ====================
app.get(
  '/api/reports',
  authenticate,
  requireRole(['admin', 'warden']),
  async (req: any, res) => {
    try {
      const { reportType } = req.query;
      let query = 'SELECT * FROM reports';
      const params: any[] = [];

      if (reportType) {
        query += ` WHERE report_type = $${params.length + 1}`;
        params.push(reportType);
      }

      query += ` ORDER BY generated_at DESC LIMIT 50`;
      const result = await pgPool.query(query, params);
      res.json(result.rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.post(
  '/api/reports/breaches',
  authenticate,
  requireRole(['admin', 'warden']),
  async (req: any, res) => {
    try {
      const { date } = req.body;
      const breachData = await pgPool.query(
        `SELECT COUNT(*) as total, vehicle_id, breach_type 
         FROM geofence_breach_log 
         WHERE DATE(created_at) = $1 
         GROUP BY vehicle_id, breach_type`,
        [date]
      );
      res.json({ date, breaches: breachData.rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

// ==================== SYSTEM SETTINGS ====================
 
/**
 * GET /api/system-settings
 * Returns current runtime settings (what the backend is actually using right now).
 * Accessible by admin and warden only.
 */
app.get(
  '/api/system-settings',
  authenticate,
  requireRole(['admin', 'warden']),
  async (_req: any, res: Response) => {
    try {
      // Return the live runtime values — always reflects what the engine is using
      const current = getRuntimeSettings();
      res.json(current);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.put(
  '/api/system-settings',
  authenticate,
  requireRole(['admin', 'warden']),
  async (req: any, res: Response) => {
    try {
      const incoming = req.body as Partial<RuntimeSystemSettings>;
 
      // Validate — only accept known keys
      const allowed: Array<keyof RuntimeSystemSettings> = [
        'speed_limit_kmh',
        'consecutive_breach_threshold',
        'proximity_warning_meters',
        'route_deviation_meters',
        'mqtt_broker_url',
        'alert_email_recipients',
      ];
 
      const invalid = Object.keys(incoming).filter(
        (k) => !allowed.includes(k as keyof RuntimeSystemSettings)
      );
      if (invalid.length > 0) {
        return res.status(400).json({ error: `Unknown setting keys: ${invalid.join(', ')}` });
      }
 
      // Persist each changed key to system_settings table
      for (const [key, value] of Object.entries(incoming)) {
        await pgPool.query(
          `INSERT INTO system_settings (park_id, settings_key, settings_value, updated_by, updated_at)
           VALUES (NULL, $1, $2::jsonb, $3, NOW())
           ON CONFLICT (park_id, settings_key)
           DO UPDATE SET
             settings_value = EXCLUDED.settings_value,
             updated_by     = EXCLUDED.updated_by,
             updated_at     = NOW()`,
          [key, JSON.stringify({ value }), req.user?.id ?? null]
        );
      }
 
      // Hot-reload into running engine — no restart required
      applyRuntimeSettings(incoming);
 
      // Audit log
      await pgPool
        .query(
          `INSERT INTO audit_log (user_id, action, details)
           VALUES ($1, 'SYSTEM_SETTINGS_UPDATED', $2)`,
          [req.user?.id ?? null, JSON.stringify(incoming)]
        )
        .catch(() => {}); // non-fatal if audit_log table doesn't exist yet
 
      res.json({
        message:  'Settings updated and applied immediately',
        applied:  incoming,
        current:  getRuntimeSettings(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);


// ==================== HEALTH CHECK ====================
app.get('/api/health', (req, res) =>
  res.json({ status: 'ok', timestamp: new Date() })
);

// ==================== SOCKET.IO ====================
io.on('connection', (socket) => {
  console.log('🔌 Frontend connected:', socket.id);
  socket.on('disconnect', () => console.log('🔌 Disconnected:', socket.id));
});

// ==================== START SERVER ====================
async function start() {
  try {
    // 1. Load geofences from DB into PARK_BOUNDARY
    await loadGeofencesFromDb(pgPool);
 
    // 2. Load system settings from DB into runtime engine
    //    This replaces all hardcoded thresholds with DB values.
    await loadRuntimeSettings(pgPool);
 
    // 3. Start MQTT subscriber (enabled for demo)
    initMqttClient(
      process.env.MQTT_BROKER || 'mqtt://mosquitto:1883',
      null, // pass tile38 client here when available
      pgPool,
      io
    );
 
    // 4. Start HTTP server
    httpServer.listen(PORT, () => {
      console.log(`🚀 Backend running on http://0.0.0.0:${PORT}`);
    });
  } catch (err: any) {
    console.error('❌ Startup error:', err.message);
    process.exit(1);
  }
}
start();