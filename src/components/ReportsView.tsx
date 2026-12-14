import { Download, FileSpreadsheet } from 'lucide-react';
import type { ReportsPayload, RestaurantSettings } from '../types/pos';
import { downloadReportsCsv, downloadSalesReportPdf } from '../lib/pdfExport';

interface ReportsViewProps {
  reports: ReportsPayload | null;
  loading: boolean;
  settings: RestaurantSettings | null;
}

export function ReportsView({ reports, loading, settings }: ReportsViewProps) {
  const currency = settings?.currencySymbol ?? '₹';

  if (loading && !reports) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-28 rounded-xl border border-slate-800 bg-[#0D1526]" />
        <div className="h-80 rounded-xl border border-slate-800 bg-[#0D1526]" />
      </div>
    );
  }

  const s = reports?.summary;

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Financial Reports &amp; Exports</h1>
          <p className="mt-1 text-sm text-slate-400">
            Daily, weekly, and monthly revenue ledgers, discount audits, and popular items
          </p>
        </div>

        {reports && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => downloadReportsCsv(reports)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-[#0D1526] px-4 text-xs font-semibold text-slate-200 hover:border-slate-600 hover:text-white whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#D4AF37]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => downloadSalesReportPdf(reports, settings)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D4AF37] px-4 text-xs font-semibold text-[#070C17] hover:bg-[#E5C158] whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Export PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* Period Sales Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-[#0D1526] sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:grid-cols-6">
        <div className="p-4">
          <p className="text-xs text-slate-400">Daily Sales</p>
          <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-white">
            {currency}{s?.dailySales ?? '0.00'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Weekly Sales</p>
          <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-white">
            {currency}{s?.weeklySales ?? '0.00'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Monthly Sales</p>
          <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-white">
            {currency}{s?.monthlySales ?? '0.00'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Total Revenue</p>
          <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-[#D4AF37]">
            {currency}{s?.totalRevenue ?? '0.00'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Tax Collected</p>
          <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-white">
            {currency}{s?.totalTaxCollected ?? '0.00'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Discounts Given</p>
          <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-emerald-400">
            {currency}{s?.totalDiscounts ?? '0.00'}
          </p>
        </div>
      </div>

      {/* Order History Ledger */}
      <section className="overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1526]">
        <div className="border-b border-slate-800/80 px-6 py-4">
          <h2 className="text-base font-semibold text-white">Complete Order History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                <th className="px-6 py-3 font-medium">Order #</th>
                <th className="px-4 py-3 font-medium">Guest</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Tender</th>
                <th className="px-4 py-3 text-right font-medium">Subtotal</th>
                <th className="px-4 py-3 text-right font-medium">Discount</th>
                <th className="px-4 py-3 text-right font-medium">Tax</th>
                <th className="px-6 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(reports?.orderHistory ?? []).map((row) => (
                <tr key={row.orderNumber} className="hover:bg-[#131E36]/60">
                  <td className="font-mono-tabular px-6 py-3 text-xs text-white">{row.orderNumber}</td>
                  <td className="px-4 py-3 text-slate-200">{row.customerName}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{row.orderType}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{row.paymentMethod}</td>
                  <td className="font-mono-tabular px-4 py-3 text-right text-slate-300">
                    {currency}{row.subtotal}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right text-emerald-400">
                    -{currency}{row.discountAmount}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right text-slate-300">
                    {currency}{row.taxAmount}
                  </td>
                  <td className="font-mono-tabular px-6 py-3 text-right font-semibold text-white">
                    {currency}{row.grandTotal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Discount Report & Popular Items */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6">
          <h2 className="mb-4 text-base font-semibold text-white">Item Sales Ranking</h2>
          <div className="divide-y divide-slate-800/60">
            {(reports?.popularItems ?? []).map((item) => (
              <div key={item.name} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-slate-200">{item.name}</span>
                <div className="font-mono-tabular flex items-center gap-4 text-xs">
                  <span className="text-slate-400">{item.quantity} sold</span>
                  <span className="font-semibold text-[#D4AF37]">{currency}{item.revenue}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6">
          <h2 className="mb-4 text-base font-semibold text-white">Discount Utilization Audit</h2>
          {(reports?.discountReport ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">No discounted bills recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {(reports?.discountReport ?? []).map((d) => (
                <div key={d.orderId} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="text-slate-200">Order #{d.orderId}</p>
                    <p className="text-xs text-slate-400">
                      {d.discountType} ({d.discountValue})
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-emerald-400">
                    -{currency}{d.discountAmount}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
