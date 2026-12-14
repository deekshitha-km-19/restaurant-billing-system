/**
 * Precision financial billing engine mirroring Java BigDecimal (HALF_UP, scale=2)
 * using integer-cent arithmetic to prevent IEEE-754 floating point drift.
 */

export type DiscountType = 'PERCENTAGE' | 'FIXED';
export type PaymentMethod = 'CASH' | 'UPI' | 'CARD';

export interface BillCalculationInput {
  items: Array<{ unitPrice: number | string; quantity: number }>;
  discountType: DiscountType;
  discountValue: number | string;
  taxPercent: number | string;
  serviceChargePercent: number | string;
}

export interface BillCalculationResult {
  subtotal: string;
  discountType: DiscountType;
  discountValue: string;
  discountAmount: string;
  taxableAmount: string;
  taxPercent: string;
  taxAmount: string;
  serviceChargePercent: string;
  serviceChargeAmount: string;
  grandTotal: string;
}

export function toCents(amount: number | string): number {
  const num = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function halfUpPercentCents(baseCents: number, percent: number | string): number {
  const pct = typeof percent === 'string' ? Number.parseFloat(percent) : percent;
  if (!Number.isFinite(pct) || pct <= 0 || baseCents <= 0) return 0;
  // Multiply by basis points (pct * 100) then divide by 10000 with HALF_UP rounding
  const bps = Math.round(pct * 100);
  return Math.round((baseCents * bps) / 10000);
}

export interface DiscountStrategy {
  calculateDiscountCents(subtotalCents: number, discountValue: number | string): number;
}

export class PercentageDiscountStrategy implements DiscountStrategy {
  calculateDiscountCents(subtotalCents: number, discountValue: number | string): number {
    const pct = Math.min(100, Math.max(0, Number(discountValue) || 0));
    const raw = halfUpPercentCents(subtotalCents, pct);
    return Math.min(subtotalCents, raw);
  }
}

export class FixedDiscountStrategy implements DiscountStrategy {
  calculateDiscountCents(subtotalCents: number, discountValue: number | string): number {
    const fixedCents = toCents(discountValue);
    return Math.min(subtotalCents, fixedCents);
  }
}

export function calculateBillTotals(input: BillCalculationInput): BillCalculationResult {
  const subtotalCents = input.items.reduce((sum, item) => {
    const unitCents = toCents(item.unitPrice);
    const qty = Math.max(1, Math.floor(item.quantity));
    return sum + unitCents * qty;
  }, 0);

  const strategy: DiscountStrategy =
    input.discountType === 'FIXED'
      ? new FixedDiscountStrategy()
      : new PercentageDiscountStrategy();

  const discountCents = strategy.calculateDiscountCents(subtotalCents, input.discountValue);
  const taxableCents = Math.max(0, subtotalCents - discountCents);
  const taxCents = halfUpPercentCents(taxableCents, input.taxPercent);
  const serviceCents = halfUpPercentCents(taxableCents, input.serviceChargePercent);
  const grandTotalCents = taxableCents + taxCents + serviceCents;

  return {
    subtotal: fromCents(subtotalCents),
    discountType: input.discountType,
    discountValue: fromCents(toCents(input.discountValue)),
    discountAmount: fromCents(discountCents),
    taxableAmount: fromCents(taxableCents),
    taxPercent: (Number(input.taxPercent) || 0).toFixed(2),
    taxAmount: fromCents(taxCents),
    serviceChargePercent: (Number(input.serviceChargePercent) || 0).toFixed(2),
    serviceChargeAmount: fromCents(serviceCents),
    grandTotal: fromCents(grandTotalCents),
  };
}
