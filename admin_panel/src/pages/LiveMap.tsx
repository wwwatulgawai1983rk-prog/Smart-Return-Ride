import { MapPin, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';

export default function LiveMap() {
  const [trips, setTrips] = useState<Array<Record<string, unknown>>>([]);
  const [showPassenger, setShowPassenger] = useState(true);
  const [showGoods, setShowGoods] = useState(true);

  const load = async () => {
    const res = await srrAdminApi.getLiveMap();
    setTrips(res.active_trips ?? []);
  };

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, []);

  const visible = trips.filter(t =>
    (t.trip_type === 'passenger' && showPassenger) || (t.trip_type === 'goods' && showGoods)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Live Operational Map Monitoring</h1>
          <p className="text-sm text-slate-500">Authorized tracking of active passenger and goods vehicles</p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={showPassenger} onChange={e => setShowPassenger(e.target.checked)} />
            Passenger Trips
          </label>
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={showGoods} onChange={e => setShowGoods(e.target.checked)} />
            Goods Trips
          </label>
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border bg-white dark:bg-slate-900 text-sm">
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-slate-900 text-slate-100 rounded-2xl p-6 min-h-[380px] flex flex-col justify-between border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-teal-400 font-semibold">
              Maharashtra Corridor Telemetry Feed
            </span>
            <span className="text-xs text-slate-400">{visible.length} active vehicle(s)</span>
          </div>
          <div className="my-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visible.map(t => (
              <div key={String(t.trip_id)} className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-amber-400">{String(t.trip_code)}</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${t.is_sharing ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
                    {t.is_sharing ? 'Live GPS Sharing' : 'Scheduled'}
                  </span>
                </div>
                <div className="mt-2 font-semibold text-sm">{String(t.driver_name)} • {String(t.vehicle_reg)}</div>
                <div className="text-xs text-slate-300 mt-1">
                  {String(t.origin_city)} → {String(t.destination_city)}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-teal-300 font-mono">
                  <MapPin size={13} />
                  {Number(t.lat).toFixed(4)}, {Number(t.lng).toFixed(4)} • {String(t.speed_kmph)} km/h
                </div>
              </div>
            ))}
          </div>
          <div className="text-xs text-slate-400">
            Privacy control enforced: locations are cleared automatically when trips reach Completed or Cancelled state.
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="font-semibold text-sm">Active Corridor Vehicles</h2>
          {visible.map(t => (
            <div key={String(t.trip_id)} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span>{String(t.driver_name)}</span>
                <span className="capitalize text-teal-700">{String(t.trip_type)}</span>
              </div>
              <div className="text-slate-500">{String(t.vehicle_model)}</div>
              <div>{String(t.origin_city)} → {String(t.destination_city)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
