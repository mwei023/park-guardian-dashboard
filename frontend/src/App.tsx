import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './contexts/ProtectedRoute';

// Auth Pages
import { LandingPage } from './pages/Landing';
import { LoginPage } from './pages/Login';
import { RegisterPage } from './pages/Register';
import { VerifyEmailPage } from './pages/VerifyEmail';
import { ForgotPasswordPage } from './pages/ForgotPassword';
import { PendingApprovalPage } from './pages/PendingApproval';

// Dashboard & Main Pages
import Dashboard from './pages/Index';

// Admin Pages
import { UserManagementPage } from './pages/admin/UserManagement';
import { FleetManagementPage } from './pages/admin/FleetManagement';
import { ReportsPage } from './pages/admin/Reports';
import { SystemSettingsPage } from './pages/admin/SystemSettings';
import { AuditLogsPage } from './pages/admin/AuditLogs';

// Driver Pages
import { DriverStatusPage } from './pages/driver/DriverStatus';

// Not Found
import NotFound from './pages/NotFound';

import './App.css';
import 'leaflet/dist/leaflet.css';

const LoadingFallback = () => (
  <div className="min-h-screen bg-slate-900 flex items-center justify-center">
    <div className="text-white">Loading...</div>
  </div>
);

function App() {
  return (
    <Suspense fallback={<LoadingFallback />}>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/pending-approval" element={<PendingApprovalPage />} />

            {/* Protected Routes - Dashboard (requires any of these roles) */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute requiredRoles={['ranger', 'warden', 'admin']}>
                  <Dashboard />
                </ProtectedRoute>
              }
            />

            {/* Admin / Warden Routes */}
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute requiredRoles={['admin', 'warden']}>
                  <UserManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/fleet"
              element={
                <ProtectedRoute requiredRoles={['admin', 'warden']}>
                  <FleetManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedRoute requiredRoles={['admin', 'warden']}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedRoute requiredRoles={['admin']}>
                  <SystemSettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute requiredRoles={['admin']}>
                  <AuditLogsPage />
                </ProtectedRoute>
              }
            />

            {/* Driver Routes */}
            <Route
              path="/driver/status"
              element={
                <ProtectedRoute requiredRoles={['driver']}>
                  <DriverStatusPage />
                </ProtectedRoute>
              }
            />

            {/* 404 Fallback */}
            <Route path="/404" element={<NotFound />} />
            <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
    </Suspense>
  );
}

export default App;