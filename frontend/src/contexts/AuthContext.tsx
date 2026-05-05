import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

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

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  register: (fullName: string, email: string, phone: string, password: string, role: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  verifyEmail: (email: string, token: string) => Promise<void>;
  resendVerificationToken: (email: string) => Promise<string>;
  forgotPassword: (email: string) => Promise<string>;
  resetPassword: (email: string, token: string, newPassword: string) => Promise<void>;
  refreshToken: (refreshToken: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(localStorage.getItem('accessToken'));
  const [refreshTokenValue, setRefreshTokenValue] = useState<string | null>(localStorage.getItem('refreshToken'));

  // Check if user is already logged in
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('accessToken');
      if (token) {
        try {
          const response = await axios.get(`${API_BASE}/api/auth/me`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          setUser(response.data);
          setAccessToken(token);
        } catch (err: any) {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          setUser(null);
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  const register = async (fullName: string, email: string, phone: string, password: string, role: string = 'ranger') => {
    setError(null);
    try {
      await axios.post(`${API_BASE}/api/auth/register`, {
        fullName,
        email,
        phone,
        password,
        role
      });
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setError(errorMsg);
      throw err;
    }
  };

  const login = async (email: string, password: string) => {
    setError(null);
    try {
      const response = await axios.post(`${API_BASE}/api/auth/login`, { email, password });
      const { accessToken, refreshToken, user: userData } = response.data;
      
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      setAccessToken(accessToken);
      setRefreshTokenValue(refreshToken);
      setUser(userData);
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setError(errorMsg);
      throw err;
    }
  };

  const logout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    setAccessToken(null);
    setRefreshTokenValue(null);
    setUser(null);
  };

  const verifyEmail = async (email: string, token: string) => {
    setError(null);
    try {
      await axios.post(`${API_BASE}/api/auth/verify-email`, { email, token });
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setError(errorMsg);
      throw err;
    }
  };

  const resendVerificationToken = async (email: string): Promise<string> => {
    setError(null);
    try {
      const response = await axios.post(`${API_BASE}/api/auth/resend-verification`, { email });
      return response.data.token;
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setError(errorMsg);
      throw err;
    }
  };

  const forgotPassword = async (email: string): Promise<string> => {
    setError(null);
    try {
      const response = await axios.post(`${API_BASE}/api/auth/forgot-password`, { email });
      return response.data.token;
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setError(errorMsg);
      throw err;
    }
  };

  const resetPassword = async (email: string, token: string, newPassword: string) => {
    setError(null);
    try {
      await axios.post(`${API_BASE}/api/auth/reset-password`, { email, token, newPassword });
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setError(errorMsg);
      throw err;
    }
  };

  const refreshToken = async (refreshTokenVal: string) => {
    try {
      const response = await axios.post(`${API_BASE}/api/auth/refresh`, { refreshToken: refreshTokenVal });
      const { accessToken } = response.data;
      localStorage.setItem('accessToken', accessToken);
      setAccessToken(accessToken);
    } catch (err: any) {
      logout();
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        isAuthenticated: !!user && user.isVerified && user.isApproved,
        register,
        login,
        logout,
        verifyEmail,
        resendVerificationToken,
        forgotPassword,
        resetPassword,
        refreshToken
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
