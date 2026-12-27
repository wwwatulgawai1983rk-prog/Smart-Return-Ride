import { Ban, CheckCircle, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';
import { formatInr } from './Dashboard';

export default function Customers() {
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (query = q) => {
    setLoading(true);
    try {
      setCustomers(await srrAdminApi.getCustomers(query));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load('');
  }, []);

  const toggleBlock = async (id: string, currentlyBlocked: boolean) => {
    const reason = !currentlyBlocked ? prompt('Enter block reason:') || 'Policy violation' : undefined;
    await srrAdminApi.blockCustomer(id, !currentlyBlocked, reason);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Customer Management</h1>
          <p className="text-sm text-slate-500">Search profiles, view booking spend, and manage account access</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && load(q)}
              placeholder="Search name, phone, email..."
              className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <button
            onClick={() => load(q)}
            className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-medium"
          >
            Search
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Phone</th>
              <th className="p-3.5">Lang</th>
              <th className="p-3.5">Bookings</th>
              <th className="p-3.5">Total Spent</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">Loading customers...</td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">No customers found.</td>
              </tr>
            ) : (
              customers.map(c => {
                const blocked = Boolean(c.is_blocked);
                return (
                  <tr key={String(c.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="p-3.5">
                      <div className="font-semibold">{String(c.full_name)}</div>
                      <div className="text-xs text-slate-500">{String(c.email ?? '—')}</div>
                    </td>
                    <td className="p-3.5 font-mono text-xs">{String(c.phone ?? '—')}</td>
                    <td className="p-3.5 uppercase text-xs">{String(c.preferred_language ?? 'en')}</td>
                    <td className="p-3.5">{String(c.total_bookings ?? 0)}</td>
                    <td className="p-3.5 font-medium">{formatInr(c.total_spent_inr)}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          blocked ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {blocked ? 'Blocked' : 'Active'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={() => toggleBlock(String(c.id), blocked)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${
                          blocked
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        {blocked ? <CheckCircle size={14} /> : <Ban size={14} />}
                        {blocked ? 'Unblock' : 'Block'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
