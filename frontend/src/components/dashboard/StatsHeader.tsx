import { useDashboard } from '@/contexts/DashboardContext';
import { Car, AlertTriangle, Clock, Radio, Wifi, WifiOff, Activity } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import logo from '@/../public/logo_full_transparent.png';

export function StatsHeader() {
  const { stats, connectionStatus, useMockData, setUseMockData } = useDashboard();

  return (
    <header className="h-14 border-b border-border bg-card flex items-center justify-between px-4 gap-4 shrink-0">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <img 
    src="/logo_circular_512.png" 
    alt="ParkSafe" 
    className="h-8 w-8 object-contain"
  />
  <span className="font-bold text-sm tracking-tight">PARK SAFETY</span>
        </div>
        {useMockData && (
          <Badge variant="outline" className="border-warning text-warning text-[10px] font-mono">
            DEMO MODE
          </Badge>
        )}
      </div>

      <div className="hidden md:flex items-center gap-6">
        <StatItem icon={<Car className="h-3.5 w-3.5" />} label="Online" value={`${stats.onlineVehicles}/${stats.totalVehicles}`} color="text-primary" />
        <StatItem icon={<AlertTriangle className="h-3.5 w-3.5" />} label="Alerts" value={String(stats.activeAlerts)} color="text-destructive" />
        <StatItem icon={<Clock className="h-3.5 w-3.5" />} label="Avg Response" value={`${stats.avgResponseTime}m`} color="text-muted-foreground" />
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => setUseMockData(!useMockData)}
          className="text-[10px] font-mono px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground hover:border-primary transition-colors"
        >
          {useMockData ? 'MOCK' : 'LIVE'}
        </button>
        <ConnectionBadge status={connectionStatus} />
      </div>
    </header>
  );
}

function StatItem({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={color}>{icon}</span>
      <span className="text-[10px] text-muted-foreground uppercase">{label}</span>
      <span className={`font-mono text-sm font-semibold ${color}`}>{value}</span>
    </div>
  );
}

function ConnectionBadge({ status }: { status: string }) {
  const config = {
    connected: { icon: <Wifi className="h-3 w-3" />, color: 'text-primary', label: 'LIVE' },
    disconnected: { icon: <WifiOff className="h-3 w-3" />, color: 'text-destructive', label: 'OFF' },
    reconnecting: { icon: <Radio className="h-3 w-3 animate-pulse" />, color: 'text-warning', label: '...' },
  }[status] || { icon: <WifiOff className="h-3 w-3" />, color: 'text-muted-foreground', label: '?' };

  return (
    <div className={`flex items-center gap-1 ${config.color}`}>
      {config.icon}
      <span className="text-[10px] font-mono">{config.label}</span>
    </div>
  );
}
