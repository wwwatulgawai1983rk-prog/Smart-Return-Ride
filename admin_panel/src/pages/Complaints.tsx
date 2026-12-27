import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';

export default function Complaints() {
  const [complaints, setComplaints] = useState<Array<Record<string, unknown>>>([]);

  const load = async () => setComplaints(await srrAdminApi.getComplaints());
  useEffect(() => {
    void load();
  }, []);

  const resolve = async (id: string) => {
    const notes = prompt('Resolution notes:') || 'Resolved by support team';
    await srrAdminApi.updateComplaint(id, { status: 'resolved', admin_notes: notes });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Complaints & Support Tickets</h1>
        <p className="text-sm text-slate-500">Track customer and driver complaints</p>
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Subject</th>
              <th className="p-3.5">Description</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {complaints.length === 0 ? (
              <tr><td colSpan={4} className="p-6 text-center text-slate-500">No open complaints.</td></tr>
            ) : complaints.map(c => (
              <tr key={String(c.id)} className="border-b">
                <td className="p-3.5 font-semibold">{String(c.subject)}</td>
                <td className="p-3.5 text-xs text-slate-600">{String(c.description)}</td>
                <td className="p-3.5 capitalize">{String(c.status)}</td>
                <td className="p-3.5 text-right">
                  {c.status !== 'resolved' && (
                    <button onClick={() => resolve(String(c.id))} className="px-3 py-1 rounded-lg bg-teal-600 text-white text-xs">
                      Resolve
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
