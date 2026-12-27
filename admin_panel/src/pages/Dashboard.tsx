import {
  AlertCircle,
  BookOpen,
  Car,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  RefreshCw,
  ShieldAlert,
  Truck,
  Users,
  TrendingUp,
  Activity,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';

export function formatInr(amount: unknown): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export default function Dashboard() {
  const [kpis, setKpis] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (isInitial = false) => {
    if (isInitial) setLoading(true);
    setError('');
    try {
      const data = await srrAdminApi.getKpis();
      setKpis(data);
    } catch (err) {
      if (isInitial) setError((err as Error).message);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    void load(true);
    const timer = setInterval(() => {
      void load(false);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-medium text-slate-500">Loading PAN India Operations Dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) return <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>;

  const cards = [
    { label: 'Total Customers', value: String(kpis?.total_customers ?? 0), icon: Users, color: 'bg-sky-500', trend: '+12% this week' },
    { label: 'Total Drivers', value: String(kpis?.total_drivers ?? 0), icon: Truck, color: 'bg-indigo-500', trend: 'PAN India Fleet' },
    { label: 'Verified Partners', value: String(kpis?.verified_drivers ?? 0), icon: CheckCircle2, color: 'bg-emerald-500', trend: 'Active & Online' },
    { label: 'Pending Approvals', value: String(kpis?.pending_driver_approvals ?? 0), icon: ShieldAlert, color: 'bg-amber-500', trend: 'Action Required' },
    { label: 'Registered Vehicles', value: String(kpis?.total_registered_vehicles ?? 0), icon: Car, color: 'bg-teal-500', trend: 'Passenger & Goods' },
    { label: 'Passenger Bookings', value: String(kpis?.passenger_bookings ?? 0), icon: BookOpen, color: 'bg-cyan-500', trend: 'Module A' },
    { label: 'Goods Transport', value: String(kpis?.goods_bookings ?? 0), icon: Package, color: 'bg-orange-500', trend: 'Module B' },
    { label: 'Empty Return Trips', value: String(kpis?.available_return_trips ?? 0), icon: RefreshCw, color: 'bg-violet-500', trend: 'Corridor Matched' },
    { label: 'Active Trips', value: String(kpis?.active_trips ?? 0), icon: Clock, color: 'bg-blue-500', trend: 'Live GPS Live' },
    { label: 'Completed Trips', value: String(kpis?.completed_trips ?? 0), icon: CheckCircle2, color: 'bg-green-500', trend: 'Successfully Delivered' },
    { label: 'Total Revenue', value: formatInr(kpis?.total_revenue_inr), icon: IndianRupee, color: 'bg-emerald-600', trend: 'Gross Volume' },
    { label: 'Platform Commission', value: formatInr(kpis?.total_platform_commission_inr), icon: TrendingUp, color: 'bg-teal-600', trend: 'Net Earnings' },
  ];

  const recentBookings = (kpis?.recent_bookings as Array<Record<string, unknown>>) ?? [];

  return (
    <div className="space-y-8 pb-12">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Live PAN India Network</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">Smart Return Ride — Control Panel</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Real-time telemetry, bookings, empty return matching, and logistics revenue.</p>
        </div>
        <button
          onClick={load}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition shadow-md shadow-orange-600/20"
        >
          <RefreshCw size={16} /> Refresh Dashboard
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {cards.map(c => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition group"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{c.label}</p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{c.value}</p>
                </div>
                <div className={`w-12 h-12 rounded-2xl ${c.color} text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition`}>
                  <Icon size={24} />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>{c.trend}</span>
                <Activity size={14} className="text-slate-400" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Bookings Activity Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent Live Bookings & Trips</h2>
            <p className="text-xs text-slate-500">Live incoming customer bookings across passenger and goods return loads.</p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400 border border-orange-200 dark:border-orange-900">
            {recentBookings.length} Recent Records
          </span>
        </div>

        {recentBookings.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
            <Package size={36} className="mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">No bookings recorded yet.</p>
            <p className="text-xs text-slate-400 mt-1">Bookings made via the customer app will instantly appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <th className="py-3 px-4">Booking Code</th>
                  <th className="py-3 px-4">Service Type</th>
                  <th className="py-3 px-4">Intercity Route</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Total Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentBookings.map(b => {
                  const status = String(b.status).toLowerCase();
                  const badgeColor =
                    status === 'completed' || status === 'paid'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : status === 'accepted' || status === 'confirmed'
                      ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400'
                      : status === 'cancelled'
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400';

                  return (
                    <tr key={String(b.id)} className="hover:bg-slate-50/75 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {String(b.booking_code)}
                      </td>
                      <td className="py-3.5 px-4 capitalize font-medium">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${String(b.booking_type) === 'passenger' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-400' : 'bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-400'}`}>
                          {String(b.booking_type)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-800 dark:text-slate-200">
                        {String(b.pickup_city)} <span className="text-orange-500 font-bold">→</span> {String(b.drop_city)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${badgeColor}`}>
                          {status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                        {formatInr(b.total_payable_inr)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
