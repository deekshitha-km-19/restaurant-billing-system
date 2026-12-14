import { useMemo } from 'react';
import { ArrowUpRight, Receipt, Clock, CheckCircle2 } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js';
import type { DashboardPayload, RestaurantSettings } from '../types/pos';
import { ChartPanel } from './ChartPanel';

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  settings: RestaurantSettings | null;
  onCreateOrder: () => void;
  onInspectOrder: (orderId: number) => void;
}

export function DashboardView({
  data,
  loading,
  settings,
  onCreateOrder,
  onInspectOrder,
}: DashboardViewProps) {
  const currency = settings?.currencySymbol ?? '₹';

  const revenueChartConfig = useMemo<ChartConfiguration>(() => {
    const labels = (data?.dailySales ?? []).map((d) =>
      new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }),
    );
    const values = (data?.dailySales ?? []).map((d) => d.revenue);

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Daily Revenue',
            data: values,
            backgroundColor: 'rgba(212, 175, 55, 0.78)',
            hoverBackgroundColor: '#E5C158',
            borderRadius: 6,
            borderSkipped: false,
            barThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F182D',
            borderColor: '#334155',
            borderWidth: 1,
            titleColor: '#F8FAFC',
            bodyColor: '#D4AF37',
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#94A3B8', font: { size: 11 } },
          },
          y: {
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            ticks: {
              color: '#94A3B8',
              font: { size: 11 },
              callback: (v) => `${currency}${v}`,
            },
          },
        },
      },
    };
  }, [data, currency]);

  const paymentChartConfig = useMemo<ChartConfiguration>(() => {
    const items = data?.paymentBreakdown ?? [];
    return {
      type: 'doughnut',
      data: {
        labels: items.map((i) => i.method),
        datasets: [
          {
            data: items.map((i) => i.amount),
            backgroundColor: ['#D4AF37', '#38BDF8', '#10B981'],
            borderColor: '#0D1526',
            borderWidth: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#CBD5E1', padding: 16, boxWidth: 10, font: { size: 12 } },
          },
        },
      },
    };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-800 bg-[#0D1526]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 rounded-xl border border-slate-800 bg-[#0D1526] lg:col-span-8" />
          <div className="h-80 rounded-xl border border-slate-800 bg-[#0D1526] lg:col-span-4" />
        </div>
      </div>
    );
  }

  const m = data?.metrics;

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Restaurant Operations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Live transaction telemetry, active queue, and menu performance
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateOrder}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#070C17] transition-colors hover:bg-[#E5C158] whitespace-nowrap shrink-0"
        >
          <span>New Counter Order</span>
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-[#0D1526] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-400">Today&apos;s Revenue</p>
          <p className="font-mono-tabular mt-2 text-3xl font-semibold text-white">
            {currency}{m?.todayRevenue ?? '0.00'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Cumulative {currency}{m?.totalRevenue ?? '0.00'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-400">Total Orders</p>
          <p className="font-mono-tabular mt-2 text-3xl font-semibold text-white">
            {m?.totalOrders ?? 0}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {m?.completedOrders ?? 0} completed · {m?.pendingOrders ?? 0} pending
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-400">Active Menu Dishes</p>
          <p className="font-mono-tabular mt-2 text-3xl font-semibold text-white">
            {m?.totalMenuItems ?? 0}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Across 6 culinary categories</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-400">Invoices & Discounts</p>
          <p className="font-mono-tabular mt-2 text-3xl font-semibold text-[#D4AF37]">
            {m?.totalInvoices ?? 0}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Discounts granted {currency}{m?.totalDiscountGiven ?? '0.00'}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6 lg:col-span-8">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">7-Day Revenue Trajectory</h2>
              <p className="text-xs text-slate-400">Settled orders across Cash, UPI, and Card</p>
            </div>
            <span className="font-mono-tabular text-xs text-[#D4AF37]">INR / {currency}</span>
          </div>
          <ChartPanel config={revenueChartConfig} heightClass="h-64" />
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6 lg:col-span-4">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-white">Payment Settlement Mix</h2>
            <p className="text-xs text-slate-400">Distribution by tender method</p>
          </div>
          <ChartPanel config={paymentChartConfig} heightClass="h-64" />
        </section>
      </div>

      {/* Recent Transactions + Popular Items */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
            <h2 className="text-base font-semibold text-white">Recent Transactions</h2>
            <span className="text-xs text-slate-400">Latest service tickets</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="px-6 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Guest</th>
                  <th className="px-4 py-3 font-medium">Service</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-6 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(data?.recentTransactions ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                      No transactions recorded yet. Create your first counter order.
                    </td>
                  </tr>
                ) : (
                  (data?.recentTransactions ?? []).map((tx) => (
                    <tr key={tx.id} className="transition-colors hover:bg-[#131E36]/60">
                      <td className="font-mono-tabular px-6 py-3.5 text-xs font-medium text-white">
                        {tx.orderNumber}
                      </td>
                      <td className="px-4 py-3.5 text-slate-200">{tx.customerName}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {tx.orderType === 'DINE_IN' ? `Dine-In · ${tx.tableNumber}` : 'Takeaway'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            tx.status === 'COMPLETED' ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {tx.status === 'COMPLETED' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          <span>{tx.status === 'COMPLETED' ? 'Completed' : 'Pending'}</span>
                        </span>
                      </td>
                      <td className="font-mono-tabular px-4 py-3.5 text-right font-medium text-white">
                        {currency}{tx.grandTotal}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectOrder(tx.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#D4AF37] hover:underline whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>{tx.status === 'COMPLETED' ? 'Invoice' : 'Settle'}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] lg:col-span-4">
          <div className="border-b border-slate-800/80 px-6 py-4">
            <h2 className="text-base font-semibold text-white">Popular Dishes</h2>
            <p className="text-xs text-slate-400">Top ordered items by quantity</p>
          </div>
          <div className="divide-y divide-slate-800/60">
            {(data?.popularItems ?? []).length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                Order items will rank here automatically.
              </div>
            ) : (
              (data?.popularItems ?? []).map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between gap-3 px-6 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.quantity} plates sold
                    </p>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-sm font-medium text-[#D4AF37]">
                    {currency}{item.revenue}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
