import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';
import { formatInr } from './Dashboard';

export default function Trips() {
  const [data, setData] = useState<{
    passenger_trips: Array<Record<string, unknown>>;
    goods_trips: Array<Record<string, unknown>>;
  }>({ passenger_trips: [], goods_trips: [] });
  const [tab, setTab] = useState<'passenger' | 'goods'>('passenger');

  useEffect(() => {
    void srrAdminApi.getTrips().then(setData);
  }, []);

  const rows = tab === 'passenger' ? data.passenger_trips : data.goods_trips;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Published Return Trips</h1>
          <p className="text-sm text-slate-500">Monitor empty-return, partial-load, and standard corridor journeys</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('passenger')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold ${
              tab === 'passenger' ? 'bg-teal-600 text-white' : 'bg-white dark:bg-slate-900 border'
            }`}
          >
            Passenger Trips ({data.passenger_trips.length})
          </button>
          <button
            onClick={() => setTab('goods')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold ${
              tab === 'goods' ? 'bg-amber-600 text-white' : 'bg-white dark:bg-slate-900 border'
            }`}
          >
            Goods Return Loads ({data.goods_trips.length})
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b bg-slate-50 dark:bg-slate-800/40">
              <th className="p-3.5">Trip Code</th>
              <th className="p-3.5">Driver</th>
              <th className="p-3.5">Corridor</th>
              <th className="p-3.5">Distance</th>
              <th className="p-3.5">Availability</th>
              <th className="p-3.5">Pricing</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(t => (
              <tr key={String(t.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                <td className="p-3.5 font-mono text-xs font-bold">{String(t.trip_code)}</td>
                <td className="p-3.5">{String(t.driver_name)}</td>
                <td className="p-3.5">
                  <div className="font-medium">
                    {String(t.origin_city)} → {String(t.destination_city)}
                  </div>
                  <div className="text-xs text-slate-500 capitalize">
                    {String(t.trip_type).replace('_', ' ')}
                  </div>
                </td>
                <td className="p-3.5">{String(t.road_distance_km)} km</td>
                <td className="p-3.5">
                  {tab === 'passenger'
                    ? `${Number(t.total_seats_available) - Number(t.booked_seats_count)} / ${String(t.total_seats_available)} seats`
                    : `${String(t.available_capacity_kg)} / ${String(t.max_capacity_kg)} kg`}
                </td>
                <td className="p-3.5 font-medium">
                  {tab === 'passenger'
                    ? `${formatInr(t.price_per_seat_inr)}/seat`
                    : `${formatInr(t.price_per_km_inr)}/km`}
                </td>
                <td className="p-3.5 capitalize">{String(t.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
