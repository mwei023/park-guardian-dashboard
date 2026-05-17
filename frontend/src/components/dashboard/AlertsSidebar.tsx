import { useDashboard } from '@/contexts/DashboardContext';
import { AlertTriangle, ShieldAlert, Gauge, MapPin, Wrench, Check, Download } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { relativeTime } from '@/lib/timeUtils';
import { exportAlertsCSV } from '@/lib/exportUtils'; // ✅ Fixed: Move CSV export to proper utility file
import { ScrollArea } from '@/components/ui/scroll-area';
import type { AlertFilter, AlertSeverity, AlertType } from '@/types/dashboard';

// ✅ Single source of truth: All AlertType values covered with consistent icon sizing
const alertIcons: Record<AlertType, React.ReactNode> = {
  geofence_breach: <MapPin className="h-4 w-4" />,
  speed: <Gauge className="h-4 w-4" />,
  sos: <ShieldAlert className="h-4 w-4" />,
  maintenance: <Wrench className="h-4 w-4" />,
  warning: <AlertTriangle className="h-4 w-4" />,
  geofence: <MapPin className="h-4 w-4" />,
  proximity_warning: <AlertTriangle className="h-4 w-4" />,
  route_deviation: <AlertTriangle className="h-4 w-4" />,
};

const severityStyles: Record<AlertSeverity, string> = {
  critical: 'bg-destructive/20 text-destructive border-destructive/30',
  high: 'bg-warning/20 text-warning border-warning/30',
  medium: 'bg-warning/10 text-warning/80 border-warning/20',
  low: 'bg-muted text-muted-foreground border-border',
};

export function AlertsSidebar() {
  const { alerts, alertFilter, setAlertFilter, acknowledgeAlert } = useDashboard();

  const filtered = alerts.filter(a => {
    if (alertFilter === 'active') return !a.resolved;
    if (alertFilter === 'resolved') return a.resolved;
    return true;
  });

  const filters: AlertFilter[] = ['all', 'active', 'resolved'];

  return (
    <div className="w-full md:w-80 border-l border-border bg-card flex flex-col shrink-0">
      {/* Header */}
      <div className="p-3 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <span className="font-semibold text-sm">Alerts</span>
          <Badge variant="secondary" className="font-mono text-[10px]">
            {filtered.length}
          </Badge>
        </div>
        <Button 
          variant="ghost" 
          size="sm" 
          className="h-7 px-2" 
          onClick={() => exportAlertsCSV(alerts)}
          title="Export alerts to CSV"
        >
          <Download className="h-3 w-3" />
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1 p-2 border-b border-border">
        {filters.map(f => (
          <button
            key={f}
            onClick={() => setAlertFilter(f)}
            className={`text-[10px] font-mono uppercase px-2 py-1 rounded transition-colors ${
              alertFilter === f 
                ? 'bg-secondary text-foreground' 
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Alerts List */}
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-2">
          {filtered.length === 0 && (
            <div className="text-center text-muted-foreground text-xs py-8">
              No alerts
            </div>
          )}
          {filtered.map(alert => (
            <div
              key={alert.id}
              className={`rounded-lg border p-3 space-y-2 ${severityStyles[alert.severity]} ${
                alert.type === 'sos' && !alert.acknowledged ? 'animate-flash-border' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {/* ✅ Safe icon lookup with fallback */}
                  {alertIcons[alert.type] || <AlertTriangle className="h-4 w-4" />}
                  <span className="font-semibold text-xs">{alert.vehicleName}</span>
                </div>
                <Badge 
                  variant="outline" 
                  className="text-[9px] font-mono shrink-0 capitalize"
                >
                  {alert.severity}
                </Badge>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                {alert.message}
              </p>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono opacity-60">
                  {relativeTime(alert.timestamp)}
                </span>
                {!alert.acknowledged && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => acknowledgeAlert(alert.id)}
                  >
                    <Check className="h-3 w-3 mr-1" />
                    ACK
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}