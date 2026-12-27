import { CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<Array<Record<string, unknown>>>([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);

  const load = async () => {
    const [v, c] = await Promise.all([srrAdminApi.getVehicles(), srrAdminApi.getCategories()]);
    setVehicles(v);
    setCategories(c);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleApprove = async (id: string, status: 'verified' | 'rejected') => {
    const reason = status === 'rejected' ? prompt('Rejection reason:') || 'RC mismatch' : undefined;
    await srrAdminApi.approveVehicle(id, status, reason);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Vehicle & RC Configuration Management</h1>
        <p className="text-sm text-slate-500">Approve registered vehicles, inspect RC seat layouts, and manage passenger & goods categories</p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Registration & Model</th>
              <th className="p-3.5">Driver</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">RC Capacity / Layout</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.map(v => {
              const status = String(v.approval_status);
              const dims = v.loading_dimensions_ft as { length?: number; width?: number; height?: number } | null;
              return (
                <tr key={String(v.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="p-3.5">
                    <div className="font-mono font-bold">{String(v.registration_number)}</div>
                    <div className="text-xs text-slate-500">{String(v.make_model)}</div>
                  </td>
                  <td className="p-3.5">{String(v.driver_name)}</td>
                  <td className="p-3.5 capitalize">{String(v.vehicle_type)}</td>
                  <td className="p-3.5 text-xs">
                    {v.vehicle_type === 'passenger' ? (
                      <span>{String(v.total_passenger_seats ?? 0)} bookable RC seats</span>
                    ) : (
                      <span>
                        {String(v.max_load_capacity_kg ?? 0)} kg
                        {dims ? ` • ${dims.length}×${dims.width}×${dims.height} ft` : ''}
                      </span>
                    )}
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        status === 'verified'
                          ? 'bg-emerald-100 text-emerald-700'
                          : status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right space-x-1.5">
                    {status !== 'verified' && (
                      <button
                        onClick={() => handleApprove(String(v.id), 'verified')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs"
                      >
                        <CheckCircle2 size={13} /> Verify
                      </button>
                    )}
                    {status !== 'rejected' && (
                      <button
                        onClick={() => handleApprove(String(v.id), 'rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-xs"
                      >
                        <XCircle size={13} /> Reject
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="text-base font-semibold mb-3">Configured Vehicle Categories</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {categories.map(c => (
            <div key={String(c.id)} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{String(c.name_en)}</span>
                <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                  {String(c.category_type)}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Base: ₹{String(c.base_rate_per_km_inr)}/km •{' '}
                {c.category_type === 'passenger'
                  ? `${String(c.default_seat_count ?? 4)} seats`
                  : `${String(c.default_capacity_kg ?? 0)} kg`}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
