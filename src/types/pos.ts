export type UserRole = 'ADMIN' | 'CASHIER';
export type OrderType = 'DINE_IN' | 'TAKEAWAY';
export type OrderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
export type DiscountType = 'PERCENTAGE' | 'FIXED';
export type PaymentMethod = 'CASH' | 'UPI' | 'CARD';

export interface StaffUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  roleId: number | null;
  roleName: UserRole;
  staffCode: string;
  isActive: boolean;
  createdAt: string;
}

export interface RestaurantSettings {
  id: number;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  gstNumber: string;
  defaultTaxPercent: string;
  defaultServiceChargePercent: string;
  currencySymbol: string;
}

export interface Category {
  id: number;
  name: string;
  displayOrder: number;
  description: string;
}

export interface MenuItem {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  description: string;
  price: string;
  imageUrl: string;
  isAvailable: boolean;
  isVeg: boolean;
  prepTimeMinutes: number;
  createdAt: string;
}

export interface DiscountPreset {
  id: number;
  code: string;
  name: string;
  type: DiscountType;
  value: string;
  isActive: boolean;
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  menuItemId: number;
  itemName: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface BillRecord {
  id: number;
  orderId: number;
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
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  paymentCode: string;
  billId: number;
  orderId: number;
  method: PaymentMethod;
  amount: string;
  status: string;
  transactionRef: string;
  paidAt: string;
}

export interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  orderId: number;
  billId: number;
  paymentId: number | null;
  restaurantName: string;
  customerName: string;
  paymentMethod: string;
  grandTotal: string;
  issuedAt: string;
  order?: OrderRecord | null;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  tableNumber: string;
  status: OrderStatus;
  cashierUserId: number | null;
  cashierName: string;
  notes: string;
  createdAt: string;
  completedAt: string | null;
  items: OrderItemRecord[];
  bill: BillRecord | null;
  payments: PaymentRecord[];
  invoice: InvoiceRecord | null;
}

export interface DashboardPayload {
  metrics: {
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    totalMenuItems: number;
    todayRevenue: string;
    totalRevenue: string;
    totalDiscountGiven: string;
    totalInvoices: number;
  };
  popularItems: Array<{ name: string; quantity: number; revenue: string }>;
  dailySales: Array<{ date: string; revenue: number }>;
  paymentBreakdown: Array<{ method: string; amount: number }>;
  recentTransactions: Array<{
    id: number;
    orderNumber: string;
    customerName: string;
    orderType: OrderType;
    tableNumber: string;
    status: OrderStatus;
    grandTotal: string;
    paymentMethod: string;
    createdAt: string;
  }>;
}

export interface ReportsPayload {
  summary: {
    dailySales: string;
    weeklySales: string;
    monthlySales: string;
    totalRevenue: string;
    totalDiscounts: string;
    totalTaxCollected: string;
  };
  popularItems: Array<{ name: string; quantity: number; revenue: string }>;
  orderHistory: Array<{
    orderNumber: string;
    customerName: string;
    orderType: string;
    status: string;
    subtotal: string;
    discountAmount: string;
    taxAmount: string;
    grandTotal: string;
    paymentMethod: string;
    createdAt: string;
  }>;
  discountReport: Array<{
    orderId: number;
    discountType: string;
    discountValue: string;
    discountAmount: string;
    subtotal: string;
    grandTotal: string;
    createdAt: string;
  }>;
}

export interface CartEntry {
  menuItem: MenuItem;
  quantity: number;
}
