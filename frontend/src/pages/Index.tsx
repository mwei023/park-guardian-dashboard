import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useDashboard } from '@/contexts/DashboardContext';
import { StatsHeader } from '@/components/dashboard/StatsHeader';
import { VehicleList } from '@/components/dashboard/VehicleList';
import { LiveMap } from '@/components/dashboard/LiveMap';
import { AlertsSidebar } from '@/components/dashboard/AlertsSidebar';
import { SettingsPanel } from '@/components/dashboard/SettingsPanel';
import { SOSPanel } from '@/components/dashboard/SOSPanel';

function DashboardContent() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { stats } = useDashboard();

  const handleLogout = () => {
    navigate('/login');
  };

  return (
    <div className="h-screen flex flex-col bg-slate-900 overflow-hidden">
      <StatsHeader />
      <div className="flex flex-1 overflow-hidden">
        <VehicleList />
        <div className="flex-1 relative">
          <LiveMap />
        </div>
        <AlertsSidebar />
      </div>
      <SettingsPanel />
      <SOSPanel />
    </div>
  );
}

export default function Dashboard() {
  return <DashboardContent />;
}
