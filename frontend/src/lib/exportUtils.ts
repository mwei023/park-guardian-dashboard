// lib/exportUtils.ts
import type { Alert } from '@/types/dashboard';

export function exportAlertsCSV(alerts: Alert[]): void {
  const headers = ['ID', 'Vehicle', 'Type', 'Severity', 'Message', 'Timestamp', 'Acknowledged', 'Resolved'];
  const rows = alerts.map(a => [
    a.id,
    a.vehicleName,
    a.type,
    a.severity,
    `"${a.message.replace(/"/g, '""')}"`, // Escape quotes for CSV
    a.timestamp,
    a.acknowledged ? 'Yes' : 'No',
    a.resolved ? 'Yes' : 'No',
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = `alerts-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  
  URL.revokeObjectURL(url);
}