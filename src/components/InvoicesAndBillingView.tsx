import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Printer,
  Receipt,
  X,
  CreditCard,
  Banknote,
  QrCode,
} from 'lucide-react';
import type {
  DiscountType,
  OrderRecord,
  PaymentMethod,
  RestaurantSettings,
} from '../types/pos';
import { calculateBillTotals } from '../lib/billing-engine';
import { downloadOrderInvoicePdf } from '../lib/pdfExport';

interface InvoicesAndBillingViewProps {
  orders: OrderRecord[];
  settings: RestaurantSettings | null;
  selectedOrderId: number | null;
  onSelectOrderId: (id: number | null) => void;
  onSettleOrder: (
    orderId: number,
    payload: {
      discountType: DiscountType;
      discountValue: string;
      taxPercent: string;
      serviceChargePercent: string;
      paymentMethod: PaymentMethod;
      transactionRef: string;
    },
  ) => Promise<OrderRecord>;
}

export function InvoicesAndBillingView({
  orders,
  settings,
  selectedOrderId,
  onSelectOrderId,
  onSettleOrder,
}: InvoicesAndBillingViewProps) {
  const currency = settings?.currencySymbol ?? '₹';
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');

  const [settleTarget, setSettleTarget] = useState<OrderRecord | null>(null);
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxPercent, setTaxPercent] = useState(settings?.defaultTaxPercent ?? '5.00');
  const [serviceChargePercent, setServiceChargePercent] = useState(
    settings?.defaultServiceChargePercent ?? '5.00',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CARD');
  const [transactionRef, setTransactionRef] = useState('');
  const [settling, setSettling] = useState(false);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => statusFilter === 'ALL' || o.status === statusFilter);
  }, [orders, statusFilter]);

  const activeInvoiceOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const settlePreview = useMemo(() => {
    if (!settleTarget) return null;
    return calculateBillTotals({
      items: settleTarget.items.map((i) => ({ unitPrice: i.unitPrice, quantity: i.quantity })),
      discountType,
      discountValue,
      taxPercent,
      serviceChargePercent,
    });
  }, [settleTarget, discountType, discountValue, taxPercent, serviceChargePercent]);

  const openSettleModal = (order: OrderRecord) => {
    setSettleTarget(order);
    setDiscountType(order.bill?.discountType ?? 'PERCENTAGE');
    setDiscountValue(order.bill?.discountValue ?? '0');
    setTaxPercent(order.bill?.taxPercent ?? settings?.defaultTaxPercent ?? '9.00');
    setServiceChargePercent(
      order.bill?.serviceChargePercent ?? settings?.defaultServiceChargePercent ?? '5.00',
    );
    setPaymentMethod('CARD');
    setTransactionRef('');
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    setSettling(true);
    try {
      const updated = await onSettleOrder(settleTarget.id, {
        discountType,
        discountValue,
        taxPercent,
        serviceChargePercent,
        paymentMethod,
        transactionRef: transactionRef.trim(),
      });
      setSettleTarget(null);
      onSelectOrderId(updated.id);
    } finally {
      setSettling(false);
    }
  };

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Billing, Payments &amp; Invoices</h1>
          <p className="mt-1 text-sm text-slate-400">
            Settle pending tables, inspect GST breakdowns, and export or print official invoices
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0D1526] p-1">
          {(['ALL', 'PENDING', 'COMPLETED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`h-8 rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-[#D4AF37] text-[#070C17]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab === 'ALL' ? 'All Orders' : tab === 'PENDING' ? 'Pending Bills' : 'Settled Invoices'}
            </button>
          ))}
        </div>
      </div>

      {/* Orders & Invoices Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1526]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                <th className="px-6 py-3.5 font-medium">Order / Invoice</th>
                <th className="px-4 py-3.5 font-medium">Customer</th>
                <th className="px-4 py-3.5 font-medium">Service</th>
                <th className="px-4 py-3.5 font-medium">Payment</th>
                <th className="px-4 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Grand Total</th>
                <th className="px-6 py-3.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                    No orders match this status filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-[#131E36]/60">
                    <td className="px-6 py-4">
                      <p className="font-mono-tabular text-xs font-semibold text-white">
                        {order.orderNumber}
                      </p>
                      <p className="font-mono-tabular mt-0.5 text-[11px] text-slate-400">
                        {order.invoice?.invoiceNumber ?? 'Invoice pending'}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-200">{order.customerName}</p>
                      <p className="text-xs text-slate-400">{order.customerPhone || 'Walk-in'}</p>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-300">
                      {order.orderType === 'DINE_IN' ? `Dine-In · ${order.tableNumber}` : 'Takeaway'}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-300">
                      {order.payments[0] ? (
                        <div>
                          <span className="font-medium text-white">{order.payments[0].method}</span>
                          <p className="font-mono-tabular text-[11px] text-slate-400">
                            {order.payments[0].transactionRef}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-500">Awaiting tender</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          order.status === 'COMPLETED' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {order.status === 'COMPLETED' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                        <span>{order.status === 'COMPLETED' ? 'Paid' : 'Pending'}</span>
                      </span>
                    </td>
                    <td className="font-mono-tabular px-4 py-4 text-right font-semibold text-white">
                      {currency}{order.bill?.grandTotal ?? '0.00'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {order.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => openSettleModal(order)}
                            className="h-8 rounded-md bg-[#D4AF37] px-3 text-xs font-semibold text-[#070C17] hover:bg-[#E5C158] whitespace-nowrap"
                          >
                            Settle Bill
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectOrderId(order.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 px-3 text-xs text-slate-200 hover:border-[#D4AF37]/60 hover:text-white whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5 text-[#D4AF37]" />
                          <span>Preview</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settle Pending Bill Modal */}
      {settleTarget && settlePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0A1120] p-6 text-slate-100 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Settle {settleTarget.orderNumber}
                </h2>
                <p className="text-xs text-slate-400">
                  {settleTarget.customerName} · {settleTarget.tableNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSettle} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Discount Type</span>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    className="h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed ({currency})</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Discount Value</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">GST (%)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(e.target.value)}
                    className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-400">Service Charge (%)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={serviceChargePercent}
                    onChange={(e) => setServiceChargePercent(e.target.value)}
                    className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#070C17] p-4 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular text-white">{currency}{settlePreview.subtotal}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Discount</span>
                  <span className="font-mono-tabular text-emerald-400">-{currency}{settlePreview.discountAmount}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>GST ({settlePreview.taxPercent}%) + Service ({settlePreview.serviceChargePercent}%)</span>
                  <span className="font-mono-tabular text-white">
                    {currency}{(Number(settlePreview.taxAmount) + Number(settlePreview.serviceChargeAmount)).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-semibold text-white">
                  <span>Payable Total</span>
                  <span className="font-mono-tabular text-[#D4AF37]">{currency}{settlePreview.grandTotal}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'CASH', label: 'Cash', icon: Banknote },
                    { id: 'UPI', label: 'UPI', icon: QrCode },
                    { id: 'CARD', label: 'Card', icon: CreditCard },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium ${
                      paymentMethod === id
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                        : 'border-slate-800 bg-[#0F182D] text-slate-400'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="Transaction Reference (optional)"
                className="h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
              />

              <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="h-10 rounded-lg border border-slate-800 px-4 text-sm text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settling}
                  className="h-10 rounded-lg bg-[#D4AF37] px-5 text-sm font-semibold text-[#070C17] hover:bg-[#E5C158] disabled:opacity-60"
                >
                  {settling ? 'Settling...' : 'Confirm Payment & Issue Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Professional Invoice Preview Modal */}
      {activeInvoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="print-only-sheet max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-800 bg-[#0A1120] p-8 text-slate-100 shadow-2xl">
            <div className="no-print mb-6 flex items-center justify-between border-b border-slate-800 pb-4">
              <span className="text-xs font-medium text-[#D4AF37]">Official Tax Invoice Preview</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadOrderInvoicePdf(activeInvoiceOrder, settings)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 text-xs font-semibold text-[#070C17] hover:bg-[#E5C158]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 text-xs font-medium text-slate-200 hover:text-white"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectOrderId(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Invoice Sheet */}
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
                <div>
                  <h2 className="font-display text-3xl font-bold text-white">
                    {settings?.name ?? 'Aurelia Bistro & Grill'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">{settings?.address}</p>
                  <p className="text-xs text-slate-400">
                    {settings?.phone} · GST: {settings?.gstNumber}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono-tabular text-sm font-semibold text-[#D4AF37]">
                    {activeInvoiceOrder.invoice?.invoiceNumber ?? `PROFORMA-${activeInvoiceOrder.orderNumber}`}
                  </p>
                  <p className="font-mono-tabular mt-1 text-xs text-slate-400">
                    Order: {activeInvoiceOrder.orderNumber}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {new Date(activeInvoiceOrder.invoice?.issuedAt ?? activeInvoiceOrder.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-slate-400">Billed To</p>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {activeInvoiceOrder.customerName}
                  </p>
                  <p className="text-slate-400">
                    {activeInvoiceOrder.customerPhone || 'Counter Guest'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-400">Service &amp; Tender</p>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {activeInvoiceOrder.orderType === 'DINE_IN'
                      ? `Dine-In · ${activeInvoiceOrder.tableNumber}`
                      : 'Takeaway'}
                  </p>
                  <p className="text-slate-400">
                    {activeInvoiceOrder.payments[0]
                      ? `${activeInvoiceOrder.payments[0].method} (${activeInvoiceOrder.payments[0].transactionRef})`
                      : 'Payment Pending'}
                  </p>
                </div>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-y border-slate-800 text-slate-400">
                    <th className="py-2.5 font-medium">Item</th>
                    <th className="py-2.5 text-right font-medium">Qty</th>
                    <th className="py-2.5 text-right font-medium">Price</th>
                    <th className="py-2.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {activeInvoiceOrder.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 text-slate-200">{item.itemName}</td>
                      <td className="font-mono-tabular py-2.5 text-right text-slate-300">
                        {item.quantity}
                      </td>
                      <td className="font-mono-tabular py-2.5 text-right text-slate-300">
                        {currency}{Number(item.unitPrice).toFixed(2)}
                      </td>
                      <td className="font-mono-tabular py-2.5 text-right font-medium text-white">
                        {currency}{Number(item.lineTotal).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {activeInvoiceOrder.bill && (
                <div className="ml-auto max-w-xs space-y-1.5 border-t border-slate-800 pt-4 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Subtotal</span>
                    <span className="font-mono-tabular text-slate-200">
                      {currency}{activeInvoiceOrder.bill.subtotal}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Discount</span>
                    <span className="font-mono-tabular text-emerald-400">
                      -{currency}{activeInvoiceOrder.bill.discountAmount}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Taxable Amount</span>
                    <span className="font-mono-tabular text-slate-200">
                      {currency}{activeInvoiceOrder.bill.taxableAmount}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>GST ({activeInvoiceOrder.bill.taxPercent}%)</span>
                    <span className="font-mono-tabular text-slate-200">
                      {currency}{activeInvoiceOrder.bill.taxAmount}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Service Charge ({activeInvoiceOrder.bill.serviceChargePercent}%)</span>
                    <span className="font-mono-tabular text-slate-200">
                      {currency}{activeInvoiceOrder.bill.serviceChargeAmount}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-800 pt-2.5 text-base font-semibold text-white">
                    <span>Grand Total</span>
                    <span className="font-mono-tabular text-[#D4AF37]">
                      {currency}{activeInvoiceOrder.bill.grandTotal}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
