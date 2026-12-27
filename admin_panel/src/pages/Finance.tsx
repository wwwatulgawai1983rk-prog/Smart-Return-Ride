import { Download, FileText, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { downloadFinanceCsv, srrAdminApi } from '../services/srrApi';
import { formatInr } from './Dashboard';

export default function Finance() {
  const [summary, setSummary] = useState<Record<string, unknown>>({});
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [rules, setRules] = useState<Array<Record<string, unknown>>>([]);
  const [activeTab, setActiveTab] = useState<'ledger' | 'slip'>('slip');

  const load = async () => {
    const [s, p, r] = await Promise.all([
      srrAdminApi.getFinanceSummary(),
      srrAdminApi.getPayments(),
      srrAdminApi.getCommissionRules(),
    ]);
    setSummary(s);
    setPayments(p);
    setRules(r);
  };

  useEffect(() => {
    void load();
  }, []);

  const verifiedPayments = payments.filter(p => {
    const st = String(p.status).toLowerCase();
    return st === 'paid' || st === 'authorized';
  });

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Financial Management & Daily Payment Slip</h1>
          <p className="text-sm text-slate-500">Confirmed gateway payments, daily payment slips, and commission rules</p>
        </div>
        <button
          onClick={() => void downloadFinanceCsv()}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition"
        >
          <Download size={16} /> Export CSV Report
        </button>
      </div>

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('slip')}
          className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition ${activeTab === 'slip' ? 'bg-orange-600 text-white shadow-md' : 'bg-white dark:bg-slate-900 text-slate-600 border border-slate-200 dark:border-slate-800'}`}
        >
          <FileText size={16} /> Daily Payment Slip
        </button>
        <button
          onClick={() => setActiveTab('ledger')}
          className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition ${activeTab === 'ledger' ? 'bg-orange-600 text-white shadow-md' : 'bg-white dark:bg-slate-900 text-slate-600 border border-slate-200 dark:border-slate-800'}`}
        >
          <CheckCircle2 size={16} /> Full Gateway Ledger
        </button>
      </div>

      {activeTab === 'slip' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Daily Payment Slip (Confirmed Success Only)</h2>
              <p className="text-xs text-slate-500">Transactions verified and confirmed by payment gateway / bank webhook.</p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {verifiedPayments.length} Confirmed Transactions
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <th className="p-3.5">Date & Time</th>
                  <th className="p-3.5">Booking Reference</th>
                  <th className="p-3.5">Payer (Customer)</th>
                  <th className="p-3.5">Gateway Order ID</th>
                  <th className="p-3.5">Confirmed Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {verifiedPayments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No confirmed successful payments recorded yet for today's payment slip.
                    </td>
                  </tr>
                ) : verifiedPayments.map(p => (
                  <tr key={String(p.id)} className="hover:bg-slate-50/75 dark:hover:bg-slate-800/50 transition">
                    <td className="p-3.5 text-xs text-slate-600 dark:text-slate-400">
                      {new Date(String(p.created_at ?? Date.now())).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 font-mono text-xs font-bold text-orange-600">
                      {String(p.booking_code ?? p.booking_id ?? 'SRR-BOOKING')}
                    </td>
                    <td className="p-3.5 font-medium">Customer #{String(p.customer_id ?? 'PAN-INDIA').slice(0, 8)}</td>
                    <td className="p-3.5 font-mono text-xs text-slate-500">{String(p.razorpay_order_id)}</td>
                    <td className="p-3.5 font-bold text-emerald-600">{formatInr(p.amount_inr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: 'Total Revenue', val: formatInr(summary.total_revenue_inr) },
              { label: 'Platform Commission', val: formatInr(summary.platform_commission_inr) },
              { label: 'Driver Payouts', val: formatInr(summary.driver_payouts_inr) },
              { label: 'Refunds Issued', val: formatInr(summary.refunded_amount_inr) },
              { label: 'Pending Payments', val: formatInr(summary.pending_payments_inr) },
            ].map(c => (
              <div key={c.label} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border">
                <div className="text-xs text-slate-500">{c.label}</div>
                <div className="text-xl font-bold mt-1">{c.val}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border overflow-x-auto p-6">
            <h2 className="text-lg font-bold mb-4">All Gateway Ledger Entries</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b bg-slate-50 dark:bg-slate-800/40">
                  <th className="p-3.5">Order ID</th>
                  <th className="p-3.5">Amount</th>
                  <th className="p-3.5">Commission</th>
                  <th className="p-3.5">Driver Payout</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">No payments recorded yet.</td>
                  </tr>
                ) : payments.map(p => (
                  <tr key={String(p.id)} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="p-3.5 font-mono text-xs">{String(p.razorpay_order_id)}</td>
                    <td className="p-3.5 font-semibold">{formatInr(p.amount_inr)}</td>
                    <td className="p-3.5">{formatInr(p.platform_commission_inr)}</td>
                    <td className="p-3.5">{formatInr(p.driver_payout_inr)}</td>
                    <td className="p-3.5 capitalize">{String(p.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
