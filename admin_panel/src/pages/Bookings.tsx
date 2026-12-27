import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';
import { formatInr } from './Dashboard';

export default function Bookings() {
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');

  const load = async () => {
    setBookings(await srrAdminApi.getBookings({ type, status, q }));
  };

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 5000);
    return () => clearInterval(timer);
  }, [type, status, q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Booking Management</h1>
          <p className="text-sm text-slate-500">Filter passenger seat & goods load bookings across cities and dates</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={type}
            onChange={e => setType(e.target.value)}
            className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">All Types</option>
            <option value="passenger">Passenger</option>
            <option value="goods">Goods</option>
          </select>
          <select
            value={status}
            onChange={e => setStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">All Statuses</option>
            {['pending', 'accepted', 'confirmed', 'ongoing', 'completed', 'cancelled', 'rejected'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && load()}
              placeholder="Booking ID, city..."
              className="pl-8 pr-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <button onClick={load} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-medium">
            Filter
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Booking ID</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Customer / Driver</th>
              <th className="p-3.5">Pickup → Drop</th>
              <th className="p-3.5">Details</th>
              <th className="p-3.5">Payable</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">No bookings match current filters.</td>
              </tr>
            ) : bookings.map(b => (
              <tr key={String(b.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                <td className="p-3.5 font-mono text-xs font-bold">{String(b.booking_code)}</td>
                <td className="p-3.5 capitalize">{String(b.booking_type)}</td>
                <td className="p-3.5 text-xs">
                  <div className="font-semibold">{String(b.customer_name)}</div>
                  <div className="text-slate-500">Driver: {String(b.driver_name)}</div>
                </td>
                <td className="p-3.5">
                  {String(b.pickup_city)} → {String(b.drop_city)}
                  <div className="text-xs text-slate-500">{String(b.road_distance_km)} km</div>
                </td>
                <td className="p-3.5 text-xs">
                  {b.booking_type === 'passenger'
                    ? `Seats: ${(b.booked_seat_codes as string[])?.join(', ')}`
                    : `${String(b.goods_weight_kg)} kg (${String(b.goods_category)})`}
                </td>
                <td className="p-3.5 font-semibold">{formatInr(b.total_payable_inr)}</td>
                <td className="p-3.5 capitalize">{String(b.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
