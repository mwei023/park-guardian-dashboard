export function relativeTime(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.max(0, now - then);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function exportAlertsCSV(alerts: { id: string; vehicleName: string; type: string; message: string; severity: string; timestamp: string; acknowledged: boolean; resolved: boolean }[]) {
  const header = 'ID,Vehicle,Type,Message,Severity,Timestamp,Acknowledged,Resolved';
  const rows = alerts.map(a =>
    `${a.id},${a.vehicleName},${a.type},"${a.message}",${a.severity},${a.timestamp},${a.acknowledged},${a.resolved}`
  );
  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alerts-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
