import { useState } from 'react';
import { useDashboard } from '@/contexts/DashboardContext';
import { Settings, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SettingsPanel() {
  const { backendUrl, setBackendUrl } = useDashboard();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(backendUrl);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 left-6 z-[2000] w-10 h-10 rounded-full bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
      >
        <Settings className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 left-6 z-[2000] bg-card border border-border rounded-xl p-4 w-72 space-y-3 shadow-xl">
      <div className="flex justify-between items-center">
        <span className="text-sm font-semibold">Settings</span>
        <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-1.5">
        <label className="text-[10px] font-mono text-muted-foreground uppercase">Backend URL</label>
        <input
          type="text"
          value={url}
          onChange={e => setUrl(e.target.value)}
          className="w-full bg-muted/50 border border-border rounded text-xs px-2 py-1.5 font-mono text-foreground focus:outline-none focus:border-primary"
        />
      </div>
      <Button size="sm" className="w-full text-xs" onClick={() => { setBackendUrl(url); setOpen(false); }}>
        Save
      </Button>
    </div>
  );
}
