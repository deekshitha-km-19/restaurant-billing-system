import { useMemo, useState } from 'react';
import {
  Minus,
  Plus,
  Search,
  Trash2,
  CreditCard,
  Banknote,
  QrCode,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import type {
  CartEntry,
  Category,
  DiscountPreset,
  DiscountType,
  MenuItem,
  OrderRecord,
  OrderType,
  PaymentMethod,
  RestaurantSettings,
} from '../types/pos';
import { calculateBillTotals } from '../lib/billing-engine';
import { DishVisual } from './DishVisual';

interface CreateOrderViewProps {
  menuItems: MenuItem[];
  categories: Category[];
  discounts: DiscountPreset[];
  settings: RestaurantSettings | null;
  onSubmitOrder: (payload: {
    customerName: string;
    customerPhone: string;
    orderType: OrderType;
    tableNumber: string;
    notes: string;
    items: Array<{ menuItemId: number; quantity: number }>;
    discountType: DiscountType;
    discountValue: string;
    taxPercent: string;
    serviceChargePercent: string;
    payNow: boolean;
    paymentMethod: PaymentMethod;
    transactionRef: string;
  }) => Promise<OrderRecord>;
  onOrderCreated: (order: OrderRecord) => void;
}

export function CreateOrderView({
  menuItems,
  categories,
  discounts,
  settings,
  onSubmitOrder,
  onOrderCreated,
}: CreateOrderViewProps) {
  const currency = settings?.currencySymbol ?? '₹';
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [cart, setCart] = useState<CartEntry[]>([]);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('DINE_IN');
  const [tableNumber, setTableNumber] = useState('T-05');
  const [notes, setNotes] = useState('');

  const [discountType, setDiscountType] = useState<DiscountType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxPercent, setTaxPercent] = useState(settings?.defaultTaxPercent ?? '5.00');
  const [serviceChargePercent, setServiceChargePercent] = useState(
    settings?.defaultServiceChargePercent ?? '5.00',
  );

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CARD');
  const [transactionRef, setTransactionRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const availableMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (!item.isAvailable) return false;
      const matchesCat = activeCategory === 'All' || item.categoryName === activeCategory;
      const matchesQuery = !q || item.name.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, search]);

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menuItem.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { menuItem: item, quantity: 1 }];
    });
  };

  const updateQty = (menuItemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.menuItem.id === menuItemId
            ? { ...entry, quantity: entry.quantity + delta }
            : entry,
        )
        .filter((entry) => entry.quantity > 0),
    );
  };

  const billPreview = useMemo(() => {
    return calculateBillTotals({
      items: cart.map((c) => ({ unitPrice: c.menuItem.price, quantity: c.quantity })),
      discountType,
      discountValue,
      taxPercent,
      serviceChargePercent,
    });
  }, [cart, discountType, discountValue, taxPercent, serviceChargePercent]);

  const handleCheckout = async (payNow: boolean) => {
    setErrorMsg(null);
    if (cart.length === 0) {
      setErrorMsg('Add at least one dish to the order cart.');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('Enter the guest or customer name.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onSubmitOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        orderType,
        tableNumber: orderType === 'DINE_IN' ? tableNumber : 'COUNTER',
        notes: notes.trim(),
        items: cart.map((c) => ({ menuItemId: c.menuItem.id, quantity: c.quantity })),
        discountType,
        discountValue,
        taxPercent,
        serviceChargePercent,
        payNow,
        paymentMethod,
        transactionRef: transactionRef.trim(),
      });
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      setDiscountValue('0');
      setTransactionRef('');
      onOrderCreated(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-panel-in grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Menu Selection */}
      <div className="space-y-5 lg:col-span-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Create Counter Order</h1>
            <p className="mt-1 text-sm text-slate-400">
              Select dishes to build the ticket and preview live tax calculations
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search available dishes..."
              className="h-10 w-full rounded-lg border border-slate-800 bg-[#0D1526] pr-3 pl-9 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0D1526] p-1">
          {['All', ...categories.map((c) => c.name)].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat
                  ? 'bg-[#D4AF37] text-[#070C17]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {availableMenu.map((item) => {
            const inCart = cart.find((c) => c.menuItem.id === item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => addToCart(item)}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1526] text-left transition-colors hover:border-[#D4AF37]/60"
              >
                <DishVisual
                  imageUrl={item.imageUrl}
                  name={item.name}
                  categoryName={item.categoryName}
                  className="h-32 w-full"
                />
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{item.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {item.categoryName} · {item.isVeg ? 'Veg' : 'Non-Veg'}
                      </p>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-sm font-semibold text-[#D4AF37]">
                      {currency}{Number(item.price).toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {inCart ? `${inCart.quantity} in cart` : 'Click to add'}
                    </span>
                    <span className="font-medium text-[#D4AF37]">+ Add</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Order Cart & Billing Engine */}
      <aside className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6 lg:col-span-5">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
          <h2 className="font-display text-2xl font-bold text-white">Order &amp; Billing</h2>
          <span className="font-mono-tabular text-xs text-slate-400">
            {cart.reduce((s, c) => s + c.quantity, 0)} items
          </span>
        </div>

        {/* Customer & Order Mode */}
        <div className="mt-4 space-y-3 border-b border-slate-800/80 pb-5">
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#070C17] p-1">
            <button
              type="button"
              onClick={() => setOrderType('DINE_IN')}
              className={`h-8 rounded-md text-xs font-medium transition-colors ${
                orderType === 'DINE_IN'
                  ? 'bg-[#D4AF37] text-[#070C17]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Dine-In Table
            </button>
            <button
              type="button"
              onClick={() => setOrderType('TAKEAWAY')}
              className={`h-8 rounded-md text-xs font-medium transition-colors ${
                orderType === 'TAKEAWAY'
                  ? 'bg-[#D4AF37] text-[#070C17]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Takeaway Counter
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Guest Name *"
              className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
            />
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone (Optional)"
              className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
            />
          </div>

          {orderType === 'DINE_IN' && (
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="Table # (e.g. T-05)"
                className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kitchen notes"
                className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
              />
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="max-h-56 divide-y divide-slate-800/60 overflow-y-auto py-2">
          {cart.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Select dishes from the menu on the left to start an order.
            </p>
          ) : (
            cart.map((entry) => (
              <div key={entry.menuItem.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{entry.menuItem.name}</p>
                  <p className="font-mono-tabular text-xs text-slate-400">
                    {currency}{Number(entry.menuItem.price).toFixed(2)} each
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateQty(entry.menuItem.id, -1)}
                    className="flex h-7 w-7 items-center justify-center rounded border border-slate-800 bg-[#070C17] text-slate-300 hover:border-slate-700"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-mono-tabular w-6 text-center text-xs font-semibold text-white">
                    {entry.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(entry.menuItem.id, 1)}
                    className="flex h-7 w-7 items-center justify-center rounded border border-slate-800 bg-[#070C17] text-slate-300 hover:border-slate-700"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateQty(entry.menuItem.id, -entry.quantity)}
                    className="ml-1 flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Discount & Tax Controls */}
        <div className="mt-2 space-y-3 border-t border-slate-800/80 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Discount Strategy</span>
            <div className="flex gap-1">
              {discounts
                .filter((d) => d.isActive)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setDiscountType(d.type);
                      setDiscountValue(d.value);
                    }}
                    className="rounded border border-slate-800 bg-[#070C17] px-2 py-1 text-[11px] font-medium text-[#D4AF37] hover:border-[#D4AF37]/50"
                  >
                    {d.code}
                  </button>
                ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as DiscountType)}
              className="h-9 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-white outline-none focus:border-[#D4AF37]"
            >
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FIXED">Fixed Amount ({currency})</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="font-mono-tabular h-9 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-white outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">GST (%)</span>
              <input
                type="number"
                min="0"
                step="0.1"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="font-mono-tabular h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-white outline-none focus:border-[#D4AF37]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Service Charge (%)</span>
              <input
                type="number"
                min="0"
                step="0.1"
                value={serviceChargePercent}
                onChange={(e) => setServiceChargePercent(e.target.value)}
                className="font-mono-tabular h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-white outline-none focus:border-[#D4AF37]"
              />
            </label>
          </div>
        </div>

        {/* Live Bill Preview */}
        <div className="mt-4 space-y-1.5 border-t border-slate-800/80 pt-4 text-xs">
          <div className="flex justify-between text-slate-400">
            <span>Subtotal</span>
            <span className="font-mono-tabular text-slate-200">{currency}{billPreview.subtotal}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Discount</span>
            <span className="font-mono-tabular text-emerald-400">-{currency}{billPreview.discountAmount}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Taxable Amount</span>
            <span className="font-mono-tabular text-slate-200">{currency}{billPreview.taxableAmount}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>GST ({billPreview.taxPercent}%)</span>
            <span className="font-mono-tabular text-slate-200">{currency}{billPreview.taxAmount}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Service Charge ({billPreview.serviceChargePercent}%)</span>
            <span className="font-mono-tabular text-slate-200">{currency}{billPreview.serviceChargeAmount}</span>
          </div>
          <div className="flex justify-between border-t border-slate-800 pt-2.5 text-base font-semibold text-white">
            <span>Grand Total</span>
            <span className="font-mono-tabular text-[#D4AF37]">{currency}{billPreview.grandTotal}</span>
          </div>
        </div>

        {/* Payment Method */}
        <div className="mt-4 space-y-2.5 border-t border-slate-800/80 pt-4">
          <span className="block text-xs font-medium text-slate-300">Payment Tender</span>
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
                className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  paymentMethod === id
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-slate-800 bg-[#070C17] text-slate-400 hover:text-white'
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
            className="h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
          />
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleCheckout(false)}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#070C17] px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-60 whitespace-nowrap"
          >
            <Clock className="h-4 w-4" />
            <span>Save Pending</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleCheckout(true)}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-3 text-xs font-semibold text-[#070C17] transition-colors hover:bg-[#E5C158] disabled:opacity-60 whitespace-nowrap"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{submitting ? 'Processing...' : 'Pay & Invoice'}</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
