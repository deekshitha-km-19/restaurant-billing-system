import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { desc, eq, asc } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';

import { closePool, db } from './src/db/index.ts';
import {
  bills,
  categories,
  customers,
  discounts,
  invoices,
  menuItems,
  orderItems,
  orders,
  payments,
  restaurantSettings,
  roles,
  users,
} from './src/db/schema.ts';
import { ensureSeedData, getFullOrderRecord, getOrCreateUser } from './src/db/repository.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  calculateBillTotals,
  fromCents,
  toCents,
  type DiscountType,
  type PaymentMethod,
} from './src/lib/billing-engine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated module-scope v1beta client for Live API (BidiGenerateContent)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const app = express();
app.use(express.json({ limit: '4mb' }));

// Health endpoint (lightweight, no eager DB probes)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'aurelia-bistro-pos' });
});

// Sync / Register current Firebase authenticated user into Cloud SQL PostgreSQL
app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const fullName =
      typeof req.body?.fullName === 'string' && req.body.fullName.trim()
        ? req.body.fullName.trim()
        : req.user!.name ?? email.split('@')[0] ?? 'Staff Member';
    const requestedRole = req.body?.requestedRole === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    const user = await getOrCreateUser(uid, email, fullName, requestedRole);
    res.json({ user });
  } catch (error) {
    console.error('Auth sync error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Auth sync failed' });
  }
});

// Bootstrap core reference data for authenticated staff
app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? '',
    );
    const [settingsRows, categoryRows, menuRows, discountRows, customerRows] = await Promise.all([
      db.select().from(restaurantSettings).limit(1),
      db.select().from(categories).orderBy(asc(categories.displayOrder)),
      db.select().from(menuItems).orderBy(asc(menuItems.id)),
      db.select().from(discounts).orderBy(asc(discounts.id)),
      db.select().from(customers).orderBy(desc(customers.id)).limit(50),
    ]);
    res.json({
      user: currentUser,
      settings: settingsRows[0] ?? null,
      categories: categoryRows,
      menuItems: menuRows,
      discounts: discountRows,
      customers: customerRows,
    });
  } catch (error) {
    console.error('Bootstrap failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load data' });
  }
});

// Dashboard analytics aggregated from PostgreSQL
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const [allOrders, allMenu, allItems, allPayments, allBills, allInvoices] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(menuItems),
      db.select().from(orderItems),
      db.select().from(payments).orderBy(desc(payments.paidAt)),
      db.select().from(bills),
      db.select().from(invoices).orderBy(desc(invoices.issuedAt)),
    ]);

    const todayKey = new Date().toISOString().slice(0, 10);
    let todayRevenueCents = 0;
    let totalRevenueCents = 0;
    let totalDiscountCents = 0;

    for (const pay of allPayments) {
      if (pay.status === 'PAID') {
        const cents = toCents(pay.amount);
        totalRevenueCents += cents;
        if (new Date(pay.paidAt).toISOString().slice(0, 10) === todayKey) {
          todayRevenueCents += cents;
        }
      }
    }

    for (const b of allBills) {
      totalDiscountCents += toCents(b.discountAmount);
    }

    const completedOrders = allOrders.filter((o) => o.status === 'COMPLETED').length;
    const pendingOrders = allOrders.filter((o) => o.status === 'PENDING').length;

    // Popular food items aggregation
    const popularityMap = new Map<string, { name: string; quantity: number; revenueCents: number }>();
    for (const item of allItems) {
      const prev = popularityMap.get(item.itemName) ?? {
        name: item.itemName,
        quantity: 0,
        revenueCents: 0,
      };
      prev.quantity += item.quantity;
      prev.revenueCents += toCents(item.lineTotal);
      popularityMap.set(item.itemName, prev);
    }
    const popularItems = Array.from(popularityMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 6)
      .map((p) => ({
        name: p.name,
        quantity: p.quantity,
        revenue: fromCents(p.revenueCents),
      }));

    // Daily revenue over last 7 days
    const dailyMap = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dailyMap.set(d.toISOString().slice(0, 10), 0);
    }
    for (const pay of allPayments) {
      if (pay.status === 'PAID') {
        const day = new Date(pay.paidAt).toISOString().slice(0, 10);
        if (dailyMap.has(day)) {
          dailyMap.set(day, (dailyMap.get(day) ?? 0) + toCents(pay.amount));
        }
      }
    }
    const dailySales = Array.from(dailyMap.entries()).map(([date, cents]) => ({
      date,
      revenue: Number((cents / 100).toFixed(2)),
    }));

    // Payment method breakdown
    const methodMap = new Map<string, number>([
      ['CASH', 0],
      ['UPI', 0],
      ['CARD', 0],
    ]);
    for (const pay of allPayments) {
      if (pay.status === 'PAID') {
        methodMap.set(pay.method, (methodMap.get(pay.method) ?? 0) + toCents(pay.amount));
      }
    }

    const billByOrderId = new Map(allBills.map((b) => [b.orderId, b]));
    const paymentByOrderId = new Map(allPayments.map((p) => [p.orderId, p]));

    const recentTransactions = allOrders.slice(0, 8).map((ord) => ({
      id: ord.id,
      orderNumber: ord.orderNumber,
      customerName: ord.customerName,
      orderType: ord.orderType,
      tableNumber: ord.tableNumber,
      status: ord.status,
      grandTotal: billByOrderId.get(ord.id)?.grandTotal ?? '0.00',
      paymentMethod: paymentByOrderId.get(ord.id)?.method ?? 'UNPAID',
      createdAt: ord.createdAt,
    }));

    res.json({
      metrics: {
        totalOrders: allOrders.length,
        completedOrders,
        pendingOrders,
        totalMenuItems: allMenu.length,
        todayRevenue: fromCents(todayRevenueCents),
        totalRevenue: fromCents(totalRevenueCents),
        totalDiscountGiven: fromCents(totalDiscountCents),
        totalInvoices: allInvoices.length,
      },
      popularItems,
      dailySales,
      paymentBreakdown: Array.from(methodMap.entries()).map(([method, cents]) => ({
        method,
        amount: Number((cents / 100).toFixed(2)),
      })),
      recentTransactions,
    });
  } catch (error) {
    console.error('Dashboard load error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Dashboard failed' });
  }
});

// Menu CRUD endpoints
app.get('/api/menu', requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(menuItems).orderBy(asc(menuItems.id));
    res.json({ menuItems: rows });
  } catch (error) {
    console.error('Menu fetch failed:', error);
    res.status(500).json({ error: 'Failed to load menu items' });
  }
});

app.post('/api/menu', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to add menu items' });
      return;
    }

    const { name, categoryName, description, price, imageUrl, isAvailable, isVeg, prepTimeMinutes } =
      req.body ?? {};
    if (!name || !categoryName || !description || price === undefined) {
      res.status(400).json({ error: 'Name, category, description, and price are required' });
      return;
    }

    const catRows = await db
      .select()
      .from(categories)
      .where(eq(categories.name, String(categoryName)))
      .limit(1);
    const categoryId = catRows[0]?.id;
    if (!categoryId) {
      res.status(400).json({ error: 'Invalid category selected' });
      return;
    }

    const cleanPrice = fromCents(toCents(price));
    const [created] = await db
      .insert(menuItems)
      .values({
        categoryId,
        categoryName: String(categoryName),
        name: String(name).trim(),
        description: String(description).trim(),
        price: cleanPrice,
        imageUrl: typeof imageUrl === 'string' ? imageUrl.trim() : '',
        isAvailable: Boolean(isAvailable ?? true),
        isVeg: Boolean(isVeg ?? false),
        prepTimeMinutes: Math.max(1, Number(prepTimeMinutes) || 15),
      })
      .returning();

    res.status(201).json({ item: created });
  } catch (error) {
    console.error('Menu create failed:', error);
    res.status(500).json({ error: 'Failed to create menu item' });
  }
});

app.put('/api/menu/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to update menu items' });
      return;
    }

    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid menu item ID' });
      return;
    }

    const { name, categoryName, description, price, imageUrl, isAvailable, isVeg, prepTimeMinutes } =
      req.body ?? {};

    let categoryId: number | undefined;
    if (categoryName) {
      const catRows = await db
        .select()
        .from(categories)
        .where(eq(categories.name, String(categoryName)))
        .limit(1);
      categoryId = catRows[0]?.id;
      if (!categoryId) {
        res.status(400).json({ error: 'Invalid category' });
        return;
      }
    }

    const [updated] = await db
      .update(menuItems)
      .set({
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(categoryId !== undefined ? { categoryId, categoryName: String(categoryName) } : {}),
        ...(description !== undefined ? { description: String(description).trim() } : {}),
        ...(price !== undefined ? { price: fromCents(toCents(price)) } : {}),
        ...(imageUrl !== undefined ? { imageUrl: String(imageUrl).trim() } : {}),
        ...(isAvailable !== undefined ? { isAvailable: Boolean(isAvailable) } : {}),
        ...(isVeg !== undefined ? { isVeg: Boolean(isVeg) } : {}),
        ...(prepTimeMinutes !== undefined
          ? { prepTimeMinutes: Math.max(1, Number(prepTimeMinutes) || 15) }
          : {}),
      })
      .where(eq(menuItems.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Menu item not found' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    console.error('Menu update failed:', error);
    res.status(500).json({ error: 'Failed to update menu item' });
  }
});

app.delete('/api/menu/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to delete menu items' });
      return;
    }

    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid menu item ID' });
      return;
    }

    // Check if used in orderItems; if so, mark unavailable instead of violating FK
    const refs = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.menuItemId, id))
      .limit(1);
    if (refs.length > 0) {
      const [archived] = await db
        .update(menuItems)
        .set({ isAvailable: false })
        .where(eq(menuItems.id, id))
        .returning();
      res.json({ deleted: false, archived, message: 'Item has existing orders and was marked unavailable.' });
      return;
    }

    await db.delete(menuItems).where(eq(menuItems.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Menu delete failed:', error);
    res.status(500).json({ error: 'Failed to delete menu item' });
  }
});

// Orders, Bills, Payments & Invoices
app.get('/api/orders', requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const orderRows = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const [allItems, allBills, allPayments, allInvoices] = await Promise.all([
      db.select().from(orderItems),
      db.select().from(bills),
      db.select().from(payments).orderBy(desc(payments.paidAt)),
      db.select().from(invoices),
    ]);

    const itemsMap = new Map<number, typeof allItems>();
    for (const item of allItems) {
      const list = itemsMap.get(item.orderId) ?? [];
      list.push(item);
      itemsMap.set(item.orderId, list);
    }
    const billMap = new Map(allBills.map((b) => [b.orderId, b]));
    const invoiceMap = new Map(allInvoices.map((i) => [i.orderId, i]));
    const paymentsMap = new Map<number, typeof allPayments>();
    for (const p of allPayments) {
      const list = paymentsMap.get(p.orderId) ?? [];
      list.push(p);
      paymentsMap.set(p.orderId, list);
    }

    const enriched = orderRows.map((o) => ({
      ...o,
      items: itemsMap.get(o.id) ?? [],
      bill: billMap.get(o.id) ?? null,
      payments: paymentsMap.get(o.id) ?? [],
      invoice: invoiceMap.get(o.id) ?? null,
    }));

    res.json({ orders: enriched });
  } catch (error) {
    console.error('Fetch orders failed:', error);
    res.status(500).json({ error: 'Failed to load orders' });
  }
});

app.post('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    const {
      customerName,
      customerPhone,
      customerEmail,
      orderType,
      tableNumber,
      notes,
      items,
      discountType,
      discountValue,
      taxPercent,
      serviceChargePercent,
      payNow,
      paymentMethod,
      transactionRef,
    } = req.body ?? {};

    if (!customerName || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Customer name and at least one menu item are required' });
      return;
    }

    const settingsRows = await db.select().from(restaurantSettings).limit(1);
    const settings = settingsRows[0];
    const restaurantName = settings?.name ?? 'Aurelia Bistro & Grill';
    const effectiveTax = taxPercent ?? settings?.defaultTaxPercent ?? '5.00';
    const effectiveService = serviceChargePercent ?? settings?.defaultServiceChargePercent ?? '5.00';

    // Validate menu items against DB
    const allMenu = await db.select().from(menuItems);
    const menuMap = new Map(allMenu.map((m) => [m.id, m]));

    const validatedLines: Array<{
      menuItemId: number;
      itemName: string;
      unitPrice: string;
      quantity: number;
      lineTotal: string;
    }> = [];

    for (const reqItem of items) {
      const dbItem = menuMap.get(Number(reqItem.menuItemId));
      if (!dbItem) {
        res.status(400).json({ error: `Menu item ${reqItem.menuItemId} not found` });
        return;
      }
      const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
      validatedLines.push({
        menuItemId: dbItem.id,
        itemName: dbItem.name,
        unitPrice: dbItem.price,
        quantity: qty,
        lineTotal: fromCents(toCents(dbItem.price) * qty),
      });
    }

    // Create customer record
    const [customer] = await db
      .insert(customers)
      .values({
        name: String(customerName).trim(),
        phone: String(customerPhone ?? '').trim(),
        email: String(customerEmail ?? '').trim(),
        loyaltyPoints: 10,
      })
      .returning();

    const uniqueOrderNumber = `ORD-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
    const cleanOrderType = orderType === 'TAKEAWAY' ? 'TAKEAWAY' : 'DINE_IN';
    const isPayingNow = Boolean(payNow);

    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderNumber: uniqueOrderNumber,
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        orderType: cleanOrderType,
        tableNumber:
          cleanOrderType === 'TAKEAWAY'
            ? 'COUNTER'
            : String(tableNumber ?? 'T-01').trim() || 'T-01',
        status: isPayingNow ? 'COMPLETED' : 'PENDING',
        cashierUserId: currentUser.id,
        cashierName: currentUser.fullName,
        notes: String(notes ?? '').trim(),
        completedAt: isPayingNow ? new Date() : null,
      })
      .returning();

    await db.insert(orderItems).values(
      validatedLines.map((line) => ({
        orderId: createdOrder.id,
        ...line,
      })),
    );

    const cleanDiscountType: DiscountType = discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
    const calc = calculateBillTotals({
      items: validatedLines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
      discountType: cleanDiscountType,
      discountValue: discountValue ?? 0,
      taxPercent: effectiveTax,
      serviceChargePercent: effectiveService,
    });

    const [createdBill] = await db
      .insert(bills)
      .values({
        orderId: createdOrder.id,
        subtotal: calc.subtotal,
        discountType: calc.discountType,
        discountValue: calc.discountValue,
        discountAmount: calc.discountAmount,
        taxableAmount: calc.taxableAmount,
        taxPercent: calc.taxPercent,
        taxAmount: calc.taxAmount,
        serviceChargePercent: calc.serviceChargePercent,
        serviceChargeAmount: calc.serviceChargeAmount,
        grandTotal: calc.grandTotal,
      })
      .returning();

    if (isPayingNow) {
      const cleanMethod: PaymentMethod =
        paymentMethod === 'UPI' || paymentMethod === 'CARD' ? paymentMethod : 'CASH';
      const payRef =
        typeof transactionRef === 'string' && transactionRef.trim()
          ? transactionRef.trim()
          : `${cleanMethod}-${Date.now().toString().slice(-6)}`;

      const [createdPayment] = await db
        .insert(payments)
        .values({
          paymentCode: `PAY-${createdOrder.id}-${Date.now().toString().slice(-5)}`,
          billId: createdBill.id,
          orderId: createdOrder.id,
          method: cleanMethod,
          amount: calc.grandTotal,
          status: 'PAID',
          transactionRef: payRef,
        })
        .returning();

      await db.insert(invoices).values({
        invoiceNumber: `INV-${new Date().getFullYear()}-${String(createdOrder.id).padStart(4, '0')}`,
        orderId: createdOrder.id,
        billId: createdBill.id,
        paymentId: createdPayment.id,
        restaurantName,
        customerName: customer.name,
        paymentMethod: cleanMethod,
        grandTotal: calc.grandTotal,
      });
    }

    const fullOrder = await getFullOrderRecord(createdOrder.id);
    res.status(201).json({ order: fullOrder });
  } catch (error) {
    console.error('Create order failed:', error);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// Settle / Pay an existing order and generate an invoice
app.post('/api/orders/:id/settle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId)) {
      res.status(400).json({ error: 'Invalid order ID' });
      return;
    }

    const existing = await getFullOrderRecord(orderId);
    if (!existing) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const { discountType, discountValue, taxPercent, serviceChargePercent, paymentMethod, transactionRef } =
      req.body ?? {};

    const settingsRows = await db.select().from(restaurantSettings).limit(1);
    const restaurantName = settingsRows[0]?.name ?? 'Aurelia Bistro & Grill';

    const cleanDiscountType: DiscountType = discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
    const calc = calculateBillTotals({
      items: existing.items.map((i) => ({ unitPrice: i.unitPrice, quantity: i.quantity })),
      discountType: cleanDiscountType,
      discountValue: discountValue ?? existing.bill?.discountValue ?? 0,
      taxPercent: taxPercent ?? existing.bill?.taxPercent ?? '5.00',
      serviceChargePercent: serviceChargePercent ?? existing.bill?.serviceChargePercent ?? '5.00',
    });

    let billId = existing.bill?.id;
    if (billId) {
      await db
        .update(bills)
        .set({
          subtotal: calc.subtotal,
          discountType: calc.discountType,
          discountValue: calc.discountValue,
          discountAmount: calc.discountAmount,
          taxableAmount: calc.taxableAmount,
          taxPercent: calc.taxPercent,
          taxAmount: calc.taxAmount,
          serviceChargePercent: calc.serviceChargePercent,
          serviceChargeAmount: calc.serviceChargeAmount,
          grandTotal: calc.grandTotal,
        })
        .where(eq(bills.id, billId));
    } else {
      const [insertedBill] = await db
        .insert(bills)
        .values({
          orderId,
          ...calc,
        })
        .returning();
      billId = insertedBill.id;
    }

    const cleanMethod: PaymentMethod =
      paymentMethod === 'UPI' || paymentMethod === 'CARD' ? paymentMethod : 'CASH';
    const payRef =
      typeof transactionRef === 'string' && transactionRef.trim()
        ? transactionRef.trim()
        : `${cleanMethod}-${Date.now().toString().slice(-6)}`;

    const [createdPayment] = await db
      .insert(payments)
      .values({
        paymentCode: `PAY-${orderId}-${Date.now().toString().slice(-5)}`,
        billId,
        orderId,
        method: cleanMethod,
        amount: calc.grandTotal,
        status: 'PAID',
        transactionRef: payRef,
      })
      .returning();

    await db
      .update(orders)
      .set({ status: 'COMPLETED', completedAt: new Date() })
      .where(eq(orders.id, orderId));

    if (!existing.invoice) {
      await db.insert(invoices).values({
        invoiceNumber: `INV-${new Date().getFullYear()}-${String(orderId).padStart(4, '0')}`,
        orderId,
        billId,
        paymentId: createdPayment.id,
        restaurantName,
        customerName: existing.customerName,
        paymentMethod: cleanMethod,
        grandTotal: calc.grandTotal,
      });
    }

    const updated = await getFullOrderRecord(orderId);
    res.json({ order: updated });
  } catch (error) {
    console.error('Settle order failed:', error);
    res.status(500).json({ error: 'Failed to settle order payment' });
  }
});

// Invoices list
app.get('/api/invoices', requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const invoiceRows = await db.select().from(invoices).orderBy(desc(invoices.issuedAt));
    const enriched = await Promise.all(
      invoiceRows.map(async (inv) => ({
        ...inv,
        order: await getFullOrderRecord(inv.orderId),
      })),
    );
    res.json({ invoices: enriched });
  } catch (error) {
    console.error('Fetch invoices failed:', error);
    res.status(500).json({ error: 'Failed to load invoices' });
  }
});

// Payments list
app.get('/api/payments', requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(payments).orderBy(desc(payments.paidAt));
    res.json({ payments: rows });
  } catch (error) {
    console.error('Fetch payments failed:', error);
    res.status(500).json({ error: 'Failed to load payments' });
  }
});

// Discounts CRUD (Admin)
app.post('/api/discounts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    const { code, name, type, value } = req.body ?? {};
    if (!code || !name || value === undefined) {
      res.status(400).json({ error: 'Code, name, and value are required' });
      return;
    }
    const [created] = await db
      .insert(discounts)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        type: type === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
        value: fromCents(toCents(value)),
        isActive: true,
      })
      .returning();
    res.status(201).json({ discount: created });
  } catch (error) {
    console.error('Create discount failed:', error);
    res.status(500).json({ error: 'Failed to create discount code' });
  }
});

// Restaurant settings update (Admin)
app.put('/api/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    const rows = await db.select().from(restaurantSettings).limit(1);
    const current = rows[0];
    if (!current) {
      res.status(404).json({ error: 'Settings not initialized' });
      return;
    }
    const { name, tagline, address, phone, email, gstNumber, defaultTaxPercent, defaultServiceChargePercent } =
      req.body ?? {};

    const [updated] = await db
      .update(restaurantSettings)
      .set({
        name: name ?? current.name,
        tagline: tagline ?? current.tagline,
        address: address ?? current.address,
        phone: phone ?? current.phone,
        email: email ?? current.email,
        gstNumber: gstNumber ?? current.gstNumber,
        defaultTaxPercent:
          defaultTaxPercent !== undefined ? Number(defaultTaxPercent).toFixed(2) : current.defaultTaxPercent,
        defaultServiceChargePercent:
          defaultServiceChargePercent !== undefined
            ? Number(defaultServiceChargePercent).toFixed(2)
            : current.defaultServiceChargePercent,
        updatedAt: new Date(),
      })
      .where(eq(restaurantSettings.id, current.id))
      .returning();

    res.json({ settings: updated });
  } catch (error) {
    console.error('Update settings failed:', error);
    res.status(500).json({ error: 'Failed to update restaurant settings' });
  }
});

// Staff & Users management (Admin)
app.get('/api/users', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.json({ users: [currentUser] });
      return;
    }
    const allUsers = await db.select().from(users).orderBy(asc(users.id));
    res.json({ users: allUsers });
  } catch (error) {
    console.error('Users fetch failed:', error);
    res.status(500).json({ error: 'Failed to load staff accounts' });
  }
});

app.patch('/api/users/:id/role', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', '');
    if (currentUser.roleName !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to manage roles' });
      return;
    }
    const targetId = Number(req.params.id);
    const nextRole = req.body?.roleName === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;
    const roleRow = await db.select().from(roles).where(eq(roles.name, nextRole)).limit(1);

    const [updated] = await db
      .update(users)
      .set({
        roleName: nextRole,
        roleId: roleRow[0]?.id ?? null,
        ...(nextActive !== undefined ? { isActive: nextActive } : {}),
      })
      .where(eq(users.id, targetId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: updated });
  } catch (error) {
    console.error('Update user role failed:', error);
    res.status(500).json({ error: 'Failed to update staff role' });
  }
});

// Reports & Analytics endpoint
app.get('/api/reports', requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const [allOrders, allBills, allPayments, allOrderItems] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(bills),
      db.select().from(payments),
      db.select().from(orderItems),
    ]);

    const billByOrder = new Map(allBills.map((b) => [b.orderId, b]));
    const payByOrder = new Map(allPayments.map((p) => [p.orderId, p]));

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 86400 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 86400 * 1000);

    let dailyCents = 0;
    let weeklyCents = 0;
    let monthlyCents = 0;
    let totalRevenueCents = 0;
    let totalDiscountCents = 0;
    let totalTaxCents = 0;

    for (const pay of allPayments) {
      if (pay.status !== 'PAID') continue;
      const cents = toCents(pay.amount);
      const paidDate = new Date(pay.paidAt);
      totalRevenueCents += cents;
      if (paidDate.toISOString().slice(0, 10) === todayStr) dailyCents += cents;
      if (paidDate >= weekAgo) weeklyCents += cents;
      if (paidDate >= monthAgo) monthlyCents += cents;
    }

    for (const b of allBills) {
      totalDiscountCents += toCents(b.discountAmount);
      totalTaxCents += toCents(b.taxAmount);
    }

    const itemStats = new Map<string, { name: string; quantity: number; revenueCents: number }>();
    for (const oi of allOrderItems) {
      const prev = itemStats.get(oi.itemName) ?? { name: oi.itemName, quantity: 0, revenueCents: 0 };
      prev.quantity += oi.quantity;
      prev.revenueCents += toCents(oi.lineTotal);
      itemStats.set(oi.itemName, prev);
    }

    const orderHistory = allOrders.map((o) => {
      const b = billByOrder.get(o.id);
      const p = payByOrder.get(o.id);
      return {
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        orderType: o.orderType,
        status: o.status,
        subtotal: b?.subtotal ?? '0.00',
        discountAmount: b?.discountAmount ?? '0.00',
        taxAmount: b?.taxAmount ?? '0.00',
        grandTotal: b?.grandTotal ?? '0.00',
        paymentMethod: p?.method ?? 'UNPAID',
        createdAt: o.createdAt,
      };
    });

    res.json({
      summary: {
        dailySales: fromCents(dailyCents),
        weeklySales: fromCents(weeklyCents),
        monthlySales: fromCents(monthlyCents),
        totalRevenue: fromCents(totalRevenueCents),
        totalDiscounts: fromCents(totalDiscountCents),
        totalTaxCollected: fromCents(totalTaxCents),
      },
      popularItems: Array.from(itemStats.values())
        .sort((a, b) => b.quantity - a.quantity)
        .map((i) => ({
          name: i.name,
          quantity: i.quantity,
          revenue: fromCents(i.revenueCents),
        })),
      orderHistory,
      discountReport: allBills
        .filter((b) => toCents(b.discountAmount) > 0)
        .map((b) => ({
          orderId: b.orderId,
          discountType: b.discountType,
          discountValue: b.discountValue,
          discountAmount: b.discountAmount,
          subtotal: b.subtotal,
          grandTotal: b.grandTotal,
          createdAt: b.createdAt,
        })),
    });
  } catch (error) {
    console.error('Reports generation failed:', error);
    res.status(500).json({ error: 'Failed to generate reports' });
  }
});

// Create HTTP server for Express + WebSocket bridge
const server = http.createServer(app);

// WebSocket servers routed manually via HTTP upgrade to avoid rejecting Vite's client socket
const wss = new WebSocketServer({ noServer: true });
const wssHmr = new WebSocketServer({ noServer: true });

wssHmr.on('connection', (hmrWs) => {
  hmrWs.send(JSON.stringify({ type: 'connected' }));
  hmrWs.on('message', () => {
    // Ignore keepalive/ping frames when HMR is disabled
  });
  hmrWs.on('error', () => {
    // Ignore socket errors on noop HMR bridge
  });
});

wss.on('connection', async (clientWs, req) => {
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  try {
    const url = new URL(req.url ?? '/ws/translate', `http://${req.headers.host ?? 'localhost'}`);
    const token = url.searchParams.get('token') ?? '';
    const targetLanguage = url.searchParams.get('targetLang') ?? 'es';
    const voiceName = url.searchParams.get('voice') ?? 'mirror';

    if (!token) {
      clientWs.send(JSON.stringify({ error: 'Authentication required for live translation.' }));
      clientWs.close(4001, 'Unauthorized');
      return;
    }

    await adminAuth.verifyIdToken(token);

    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on the server.' }));
      clientWs.close(1011, 'Missing API key');
      return;
    }

    const config: Record<string, unknown> = {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      translationConfig: {
        targetLanguageCode: targetLanguage,
        echoTargetLanguage: false,
      },
    };

    if (voiceName && voiceName !== 'mirror') {
      config.speechConfig = {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      };
    }

    liveSession = await liveAi.live.connect({
      model: 'gemini-4-live-translate',
      config: config as never,
      callbacks: {
        onopen: () => {
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ ready: true, targetLanguage }));
          }
        },
        onmessage: (message: LiveServerMessage) => {
          if (closed || clientWs.readyState !== WebSocket.OPEN) return;
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            clientWs.send(
              JSON.stringify({ inputTranscript: content.inputTranscription.text }),
            );
          }
          if (content?.outputTranscription?.text) {
            clientWs.send(
              JSON.stringify({ outputTranscript: content.outputTranscription.text }),
            );
          }
          if (content?.interrupted) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
            }
          }
        },
        onerror: (err: unknown) => {
          console.error('Gemini Live Translate error:', err);
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            const msg = err instanceof Error ? err.message : 'Live translation session error';
            clientWs.send(JSON.stringify({ error: msg }));
          }
        },
        onclose: () => {
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            clientWs.close();
          }
        },
      },
    });
  } catch (err) {
    console.error('Failed to establish Live Translate session:', err);
    if (clientWs.readyState === WebSocket.OPEN) {
      const msg = err instanceof Error ? err.message : 'Unable to start live translation';
      clientWs.send(JSON.stringify({ error: msg }));
      clientWs.close();
    }
    return;
  }

  clientWs.on('message', (raw) => {
    if (!liveSession || closed) return;
    try {
      const payload = JSON.parse(raw.toString());
      if (typeof payload.audio === 'string' && payload.audio.length > 0) {
        liveSession.sendRealtimeInput({
          audio: {
            data: payload.audio,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      }
    } catch (err) {
      console.error('Error forwarding audio chunk:', err);
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      liveSession?.close();
    } catch {
      // Ignore cleanup errors
    }
  });
});

// Mount Vite middleware in development or serve built dist/ in production
const isProd = process.env.NODE_ENV === 'production';

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const protocols = String(req.headers['sec-websocket-protocol'] ?? '')
    .split(',')
    .map((p) => p.trim());

  if (url.pathname === '/ws/translate') {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
    return;
  }

  if (!isProd && protocols.includes('vite-hmr')) {
    wssHmr.handleUpgrade(req, socket, head, (ws) => {
      wssHmr.emit('connection', ws, req);
    });
    return;
  }

  socket.destroy();
});

async function startServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Aurelia Bistro POS server running on http://0.0.0.0:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await closePool();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
