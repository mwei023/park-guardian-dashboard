import { useState } from 'react';
import { useDashboard } from '@/contexts/DashboardContext';
import { Search, MapPin, ChevronLeft, ChevronRight } from 'lucide-react';
import { relativeTime } from '@/lib/timeUtils';
import { ScrollArea } from '@/components/ui/scroll-area';

export function VehicleList() {
  const { vehicles, focusVehicle, selectedVehicle } = useDashboard();
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = vehicles.filter(v =>
    v.name.toLowerCase().includes(search.toLowerCase()) ||
    v.id.toLowerCase().includes(search.toLowerCase())
  );

  if (collapsed) {
    return (
      <div className="w-10 border-r border-border bg-card flex flex-col items-center py-3 shrink-0">
        <button onClick={() => setCollapsed(false)} className="text-muted-foreground hover:text-foreground">
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="mt-4 flex flex-col items-center gap-2">
          {vehicles.filter(v => v.online).slice(0, 5).map(v => (
            <div
              key={v.id}
              className={`w-2.5 h-2.5 rounded-full cursor-pointer ${
                v.status === 'alert' ? 'bg-destructive animate-pulse' : v.status === 'warning' ? 'bg-warning' : 'bg-primary'
              }`}
              title={v.name}
              onClick={() => focusVehicle(v.id)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full md:w-64 border-r border-border bg-card flex flex-col shrink-0">
      <div className="p-3 border-b border-border flex items-center justify-between">
        <span className="font-semibold text-sm">Vehicles</span>
        <button onClick={() => setCollapsed(true)} className="text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="p-2 border-b border-border">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search vehicles..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-muted/50 border border-border rounded text-xs pl-7 pr-2 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-1">
          {filtered.map(v => (
            <button
              key={v.id}
              onClick={() => focusVehicle(v.id)}
              className={`w-full text-left rounded-md p-2.5 mb-0.5 transition-colors hover:bg-secondary ${
                selectedVehicle?.id === v.id ? 'bg-secondary' : ''
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className={`w-2 h-2 rounded-full ${v.online ? 'bg-primary' : 'bg-muted-foreground'}`} />
                <span className="text-xs font-medium truncate">{v.name}</span>
              </div>
              <div className="flex items-center justify-between ml-4">
                <span className="text-[10px] font-mono text-muted-foreground">{v.speed} km/h</span>
                <span className="text-[10px] font-mono text-muted-foreground">{relativeTime(v.lastUpdate)}</span>
              </div>
              <div className="ml-4 mt-0.5 flex items-center gap-1">
                <MapPin className="h-2.5 w-2.5 text-muted-foreground" />
                <span className="text-[9px] font-mono text-muted-foreground">
                  {v.lat.toFixed(3)}, {v.lng.toFixed(3)}
                </span>
              </div>
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
