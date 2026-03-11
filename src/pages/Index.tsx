import { DashboardProvider } from '@/contexts/DashboardContext';
import { StatsHeader } from '@/components/dashboard/StatsHeader';
import { LiveMap } from '@/components/dashboard/LiveMap';
import { AlertsSidebar } from '@/components/dashboard/AlertsSidebar';
import { VehicleList } from '@/components/dashboard/VehicleList';
import { SOSPanel } from '@/components/dashboard/SOSPanel';
import { SettingsPanel } from '@/components/dashboard/SettingsPanel';

const Index = () => {
  return (
    <DashboardProvider>
      <div className="h-screen flex flex-col overflow-hidden">
        <StatsHeader />
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div className="hidden md:flex">
            <VehicleList />
          </div>
          <LiveMap />
          <AlertsSidebar />
        </div>
        <SOSPanel />
        <SettingsPanel />
      </div>
    </DashboardProvider>
  );
};

export default Index;
