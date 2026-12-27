import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';

export default function AuditLogs() {
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    void srrAdminApi.getAuditLogs().then(setLogs);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Admin Activity & Audit Logs</h1>
        <p className="text-sm text-slate-500">Immutable record of every administrative verification, block, and configuration change</p>
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Timestamp</th>
              <th className="p-3.5">Action</th>
              <th className="p-3.5">Entity</th>
              <th className="p-3.5">IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={4} className="p-6 text-center text-slate-500">No audit entries yet.</td></tr>
            ) : logs.map(l => (
              <tr key={String(l.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                <td className="p-3.5 text-xs font-mono">{new Date(String(l.created_at)).toLocaleString()}</td>
                <td className="p-3.5 font-mono text-xs font-semibold text-teal-700">{String(l.action)}</td>
                <td className="p-3.5 text-xs">{String(l.entity_type)} ({String(l.entity_id ?? 'global')})</td>
                <td className="p-3.5 text-xs font-mono">{String(l.ip_address ?? '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
