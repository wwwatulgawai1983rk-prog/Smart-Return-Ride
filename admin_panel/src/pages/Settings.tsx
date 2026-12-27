import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { srrAdminApi } from '../services/srrApi';

export default function Settings() {
  const [settings, setSettings] = useState<Array<{ key: string; value: unknown; description: string }>>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedMsg, setSavedMsg] = useState('');

  const load = async () => {
    const list = await srrAdminApi.getSettings();
    setSettings(list);
    const next: Record<string, string> = {};
    for (const item of list) next[item.key] = JSON.stringify(item.value, null, 2);
    setDrafts(next);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (key: string) => {
    setSavedMsg('');
    try {
      const parsed = JSON.parse(drafts[key]);
      await srrAdminApi.updateSettings({ [key]: parsed });
      setSavedMsg(`Updated '${key}' (recorded in audit log)`);
      await load();
    } catch (err) {
      alert(`Invalid JSON for ${key}: ${(err as Error).message}`);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Platform Settings & Rules</h1>
        <p className="text-sm text-slate-500">Configure Route Matching tolerances, languages (EN/HI/MR), app versions, legal URLs, and support info</p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm border border-emerald-200">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {settings.map(s => (
          <div key={s.key} className="bg-white dark:bg-slate-900 rounded-2xl border p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-sm font-bold">{s.key}</div>
                <div className="text-xs text-slate-500">{s.description}</div>
              </div>
              <button
                onClick={() => handleSave(s.key)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium"
              >
                <Save size={13} /> Save
              </button>
            </div>
            <textarea
              rows={4}
              value={drafts[s.key] ?? ''}
              onChange={e => setDrafts(prev => ({ ...prev, [s.key]: e.target.value }))}
              className="w-full font-mono text-xs p-2.5 rounded-xl border bg-slate-50 dark:bg-slate-950"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
