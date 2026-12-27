import { Ban, CheckCircle2, Star, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';
import { formatInr } from './Dashboard';

export default function Drivers() {
  const [drivers, setDrivers] = useState<Array<Record<string, unknown>>>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (kycStatus = filter) => {
    setLoading(true);
    try {
      setDrivers(await srrAdminApi.getDrivers(kycStatus));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load('');
  }, []);

  const handleKyc = async (id: string, status: 'verified' | 'rejected') => {
    const reason = status === 'rejected' ? prompt('Rejection reason:') || 'Invalid documents' : undefined;
    await srrAdminApi.verifyDriverKyc(id, status, reason);
    await load();
  };

  const handleBlock = async (id: string, isBlocked: boolean) => {
    await srrAdminApi.blockDriver(id, !isBlocked, !isBlocked ? 'Admin action' : undefined);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Driver Management & KYC Verification</h1>
          <p className="text-sm text-slate-500">Verify Driving Licences, Aadhaar, and manage driver accounts</p>
        </div>

        <div className="flex gap-2">
          {['', 'pending', 'under_review', 'verified', 'rejected'].map(st => (
            <button
              key={st || 'all'}
              onClick={() => {
                setFilter(st);
                void load(st);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border ${
                filter === st
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              {st ? st.replace('_', ' ') : 'All'}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Driver</th>
              <th className="p-3.5">Licence / Aadhaar</th>
              <th className="p-3.5">Vehicles</th>
              <th className="p-3.5">Rating & Trips</th>
              <th className="p-3.5">Earnings</th>
              <th className="p-3.5">KYC Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">Loading drivers...</td>
              </tr>
            ) : drivers.map(d => {
              const profile = (d.driver_profile ?? {}) as Record<string, unknown>;
              const kyc = String(profile.kyc_status ?? 'pending');
              const vehicles = (d.vehicles as Array<Record<string, unknown>>) ?? [];
              const blocked = Boolean(d.is_blocked);
              return (
                <tr key={String(d.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="p-3.5">
                    <div className="font-semibold">{String(d.full_name)}</div>
                    <div className="text-xs text-slate-500 font-mono">{String(d.phone ?? '—')}</div>
                  </td>
                  <td className="p-3.5 text-xs">
                    <div className="font-mono">{String(profile.driving_licence_number ?? 'Not submitted')}</div>
                    <div className="text-slate-500">Aadhaar ****{String(profile.aadhaar_last4 ?? '----')}</div>
                  </td>
                  <td className="p-3.5 text-xs">
                    {vehicles.length === 0 ? (
                      <span className="text-slate-400">None</span>
                    ) : (
                      vehicles.map(v => (
                        <div key={String(v.id)}>
                          {String(v.registration_number)} ({String(v.vehicle_type)})
                        </div>
                      ))
                    )}
                  </td>
                  <td className="p-3.5 text-xs">
                    <div className="flex items-center gap-1 font-semibold">
                      <Star size={13} className="text-amber-500 fill-amber-500" />
                      {String(profile.rating_avg ?? 5)}
                    </div>
                    <div className="text-slate-500">{String(profile.total_trips ?? 0)} trips</div>
                  </td>
                  <td className="p-3.5 font-medium">{formatInr(profile.total_earnings_inr)}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        kyc === 'verified'
                          ? 'bg-emerald-100 text-emerald-700'
                          : kyc === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {kyc.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="p-3.5 text-right space-x-1.5">
                    {kyc !== 'verified' && (
                      <button
                        onClick={() => handleKyc(String(d.id), 'verified')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                      >
                        <CheckCircle2 size={13} /> Approve
                      </button>
                    )}
                    {kyc !== 'rejected' && (
                      <button
                        onClick={() => handleKyc(String(d.id), 'rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-xs font-medium"
                      >
                        <XCircle size={13} /> Reject
                      </button>
                    )}
                    <button
                      onClick={() => handleBlock(String(d.id), blocked)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                    >
                      <Ban size={13} /> {blocked ? 'Unblock' : 'Block'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
