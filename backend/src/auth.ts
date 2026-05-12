import bcryptjs from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { Pool } from 'pg';
import crypto from 'crypto';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: 'ranger' | 'warden' | 'driver' | 'admin';
  parkId?: string;
  isVerified: boolean;
  isApproved: boolean;
  isSuspended: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface AuthToken {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class AuthService {
  private db: Pool;

  constructor(db: Pool) {
    this.db = db;
  }

  /**
   * Hash password using bcryptjs
   */
  async hashPassword(password: string): Promise<string> {
    const salt = await bcryptjs.genSalt(10);
    return bcryptjs.hash(password, salt);
  }

  /**
   * Compare plain password with hash
   */
  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcryptjs.compare(password, hash);
  }

  /**
   * Register a new user
   */
  async register(
    fullName: string,
    email: string,
    phone: string,
    password: string,
    role: string = 'ranger',
    parkId?: string
  ): Promise<User> {
    // Check if user already exists
    const existing = await this.db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      throw new Error('User with this email already exists');
    }

    const passwordHash = await this.hashPassword(password);
    const verificationToken = crypto.randomBytes(3).toString('hex').toUpperCase(); // 6-character token
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const result = await this.db.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, park_id, verification_token, verification_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, full_name as "fullName", email, phone, role, park_id as "parkId", is_verified as "isVerified", 
                 is_approved as "isApproved", is_suspended as "isSuspended", created_at as "createdAt"`,
      [fullName, email, phone, passwordHash, role, parkId || null, verificationToken, verificationExpires]
    );

    return result.rows[0] as User;
  }

  /**
   * Verify email with token
   */
  async verifyEmail(email: string, token: string): Promise<boolean> {
    const result = await this.db.query(
      `UPDATE users 
       SET is_verified = true, verification_token = NULL, verification_expires_at = NULL
       WHERE email = $1 AND verification_token = $2 AND verification_expires_at > NOW()
       RETURNING id`,
      [email, token]
    );

    return result.rows.length > 0;
  }

  /**
   * Resend verification email (in real impl, send actual email)
   */
  async resendVerificationToken(email: string): Promise<string> {
    const verificationToken = crypto.randomBytes(3).toString('hex').toUpperCase();
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const result = await this.db.query(
      `UPDATE users 
       SET verification_token = $1, verification_expires_at = $2
       WHERE email = $3
       RETURNING verification_token`,
      [verificationToken, verificationExpires, email]
    );

    if (result.rows.length === 0) {
      throw new Error('User not found');
    }

    return verificationToken;
  }

  /**
   * Login user and return JWT tokens
   */
  async login(email: string, password: string): Promise<AuthToken & { user: User }> {
    const result = await this.db.query(
      `SELECT id, full_name as "fullName", email, phone, role, park_id as "parkId", 
              password_hash as "passwordHash", is_verified as "isVerified", 
              is_approved as "isApproved", is_suspended as "isSuspended", created_at as "createdAt"
       FROM users WHERE email = $1`,
      [email]
    );

    if (result.rows.length === 0) {
      throw new Error('Invalid email or password');
    }

    const user = result.rows[0];

    if (user.isSuspended) {
      throw new Error('User account has been suspended');
    }

    const passwordMatch = await this.comparePassword(password, user.passwordHash);
    if (!passwordMatch) {
      throw new Error('Invalid email or password');
    }

    // Update last login
    await this.db.query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);

    const authToken = this.generateTokens(user.id, user.email, user.role);
    
    delete (user as any).passwordHash;
    return { ...authToken, user };
  }

  /**
   * Generate JWT tokens
   */
  generateTokens(userId: string, email: string, role: string): AuthToken {
    const accessTokenPayload = { userId, email, role, type: 'access' };
    const refreshTokenPayload = { userId, email, role, type: 'refresh' };

    const accessToken = jwt.sign(accessTokenPayload, JWT_SECRET, { expiresIn: '1h' });
    const refreshToken = jwt.sign(refreshTokenPayload, JWT_REFRESH_SECRET, { expiresIn: '7d' });

    return {
      accessToken,
      refreshToken,
      expiresIn: 3600 // 1 hour in seconds
    };
  }

  /**
   * Verify and decode JWT token
   */
  verifyToken(token: string): any {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (err: any) {
      throw new Error(`Invalid token: ${err.message}`);
    }
  }

  /**
   * Refresh access token using refresh token
   */
  refreshAccessToken(refreshToken: string): AuthToken {
    try {
      const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as any;
      return this.generateTokens(decoded.userId, decoded.email, decoded.role);
    } catch (err: any) {
      throw new Error(`Invalid refresh token: ${err.message}`);
    }
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(email: string): Promise<string> {
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    const result = await this.db.query(
      `UPDATE users 
       SET password_reset_token = $1, password_reset_expires_at = $2
       WHERE email = $3
       RETURNING id`,
      [resetToken, resetExpires, email]
    );

    if (result.rows.length === 0) {
      throw new Error('User not found');
    }

    return resetToken;
  }

  /**
   * Reset password with token
   */
  async resetPassword(email: string, token: string, newPassword: string): Promise<boolean> {
    const passwordHash = await this.hashPassword(newPassword);

    const result = await this.db.query(
      `UPDATE users 
       SET password_hash = $1, password_reset_token = NULL, password_reset_expires_at = NULL
       WHERE email = $2 AND password_reset_token = $3 AND password_reset_expires_at > NOW()
       RETURNING id`,
      [passwordHash, email, token]
    );

    return result.rows.length > 0;
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<User | null> {
    const result = await this.db.query(
      `SELECT id, full_name as "fullName", email, phone, role, park_id as "parkId", 
              is_verified as "isVerified", is_approved as "isApproved", 
              is_suspended as "isSuspended", created_at as "createdAt", last_login as "lastLogin"
       FROM users WHERE id = $1`,
      [userId]
    );

    return result.rows[0] || null;
  }

  /**
   * List all users (admin only)
   */
  async listUsers(parkId?: string, filters?: any): Promise<User[]> {
    let query = `SELECT id, full_name as "fullName", email, phone, role, park_id as "parkId", 
                        is_verified as "isVerified", is_approved as "isApproved", 
                        is_suspended as "isSuspended", created_at as "createdAt", last_login as "lastLogin"
                 FROM users WHERE 1=1`;
    const params: any[] = [];

    if (parkId) {
      query += ` AND park_id = $${params.length + 1}`;
      params.push(parkId);
    }

    if (filters?.role) {
      query += ` AND role = $${params.length + 1}`;
      params.push(filters.role);
    }

    if (filters?.isApproved !== undefined) {
      query += ` AND is_approved = $${params.length + 1}`;
      params.push(filters.isApproved);
    }

    query += ` ORDER BY created_at DESC LIMIT 100`;

    const result = await this.db.query(query, params);
    return result.rows;
  }

  /**
   * Approve or reject user (admin only)
   */
  async approveUser(userId: string, approved: boolean): Promise<boolean> {
    const result = await this.db.query(
      `UPDATE users SET is_approved = $1, updated_at = NOW() WHERE id = $2 RETURNING id`,
      [approved, userId]
    );
    return result.rows.length > 0;
  }

  /**
   * Change user role (admin only)
   */
  async changeUserRole(userId: string, newRole: string): Promise<boolean> {
    if (!['ranger', 'warden', 'driver', 'admin'].includes(newRole)) {
      throw new Error('Invalid role');
    }

    const result = await this.db.query(
      `UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2 RETURNING id`,
      [newRole, userId]
    );
    return result.rows.length > 0;
  }

  /**
   * Suspend or activate user (admin only)
   */
  async suspendUser(userId: string, suspended: boolean): Promise<boolean> {
    const result = await this.db.query(
      `UPDATE users SET is_suspended = $1, updated_at = NOW() WHERE id = $2 RETURNING id`,
      [suspended, userId]
    );
    return result.rows.length > 0;
  }
}
