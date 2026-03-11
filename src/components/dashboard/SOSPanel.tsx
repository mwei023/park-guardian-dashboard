import { useState, useEffect, useCallback } from 'react';
import { useDashboard } from '@/contexts/DashboardContext';
import { ShieldAlert, Phone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SOSPanel() {
  const { sosActive, sosEvent, dismissSOS, triggerSOS, vehicles } = useDashboard();
  const [showConfirm, setShowConfirm] = useState(false);
  const [countdown, setCountdown] = useState(300); // 5 min

  // Keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 's' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        setShowConfirm(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!sosActive) {
      setCountdown(300);
      return;
    }
    const interval = setInterval(() => {
      setCountdown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [sosActive]);

  const handleConfirmSOS = useCallback(() => {
    const firstOnline = vehicles.find(v => v.online) || vehicles[0];
    triggerSOS({
      vehicleId: firstOnline.id,
      vehicleName: firstOnline.name,
      lat: firstOnline.lat,
      lng: firstOnline.lng,
      timestamp: new Date().toISOString(),
      message: 'Manual SOS trigger (demo)',
    });
    setShowConfirm(false);
  }, [vehicles, triggerSOS]);

  const formatCountdown = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <>
      {/* SOS Button - fixed position */}
      <button
        onClick={() => setShowConfirm(true)}
        className="fixed bottom-6 right-6 z-[2000] w-14 h-14 rounded-full bg-destructive hover:bg-destructive/90 flex items-center justify-center shadow-lg shadow-destructive/30 transition-transform hover:scale-105 active:scale-95"
        title="Press S for SOS"
      >
        <ShieldAlert className="h-6 w-6 text-destructive-foreground" />
      </button>

      {/* Confirmation Modal */}
      {showConfirm && !sosActive && (
        <div className="fixed inset-0 z-[3000] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-destructive/30 rounded-xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center">
                <ShieldAlert className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Trigger SOS Alert?</h3>
                <p className="text-[11px] text-muted-foreground">This will notify all rangers immediately</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowConfirm(false)}>Cancel</Button>
              <Button variant="destructive" className="flex-1" onClick={handleConfirmSOS}>
                CONFIRM SOS
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Active SOS Overlay */}
      {sosActive && sosEvent && (
        <div className="fixed inset-0 z-[3000] bg-background/90 backdrop-blur flex items-center justify-center p-4">
          <div className="bg-card border-2 border-destructive rounded-xl p-8 max-w-md w-full space-y-6 animate-flash-border">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-destructive animate-pulse-emergency flex items-center justify-center">
                  <ShieldAlert className="h-6 w-6 text-destructive-foreground" />
                </div>
                <div>
                  <h2 className="font-bold text-lg text-destructive">SOS ACTIVE</h2>
                  <p className="text-xs text-muted-foreground">{sosEvent.vehicleName}</p>
                </div>
              </div>
              <button onClick={dismissSOS} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-muted/50 rounded-lg p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Location</span>
                <span className="font-mono">{sosEvent.lat.toFixed(4)}, {sosEvent.lng.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Time</span>
                <span className="font-mono">{new Date(sosEvent.timestamp).toLocaleTimeString()}</span>
              </div>
            </div>

            <div className="text-center space-y-2">
              <div className="text-2xl font-mono font-bold text-warning">{formatCountdown(countdown)}</div>
              <p className="text-xs text-muted-foreground">Rangers notified — ETA countdown</p>
            </div>

            <div className="bg-secondary rounded-lg p-3 space-y-2">
              <div className="text-[10px] font-mono text-muted-foreground uppercase">Emergency Contacts</div>
              <div className="flex items-center gap-2 text-sm">
                <Phone className="h-3 w-3 text-primary" />
                <span>Park HQ: +27 13 735 4000</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Phone className="h-3 w-3 text-destructive" />
                <span>Emergency: 112</span>
              </div>
            </div>

            <Button variant="outline" className="w-full" onClick={dismissSOS}>
              Dismiss Alert
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
