import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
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
} from './schema.ts';
import {
  calculateBillTotals,
  fromCents,
  toCents,
  type DiscountType,
  type PaymentMethod,
} from '../lib/billing-engine.ts';

let seededOnce = false;

export async function ensureSeedData(): Promise<void> {
  if (seededOnce) return;
  try {
    await db
      .insert(roles)
      .values([
        { name: 'ADMIN', description: 'Full restaurant administration, menu, pricing, and reports' },
        { name: 'CASHIER', description: 'POS order creation, billing, invoicing, and payment settlement' },
      ])
      .onConflictDoNothing({ target: roles.name });

    const existingSettings = await db.select().from(restaurantSettings).limit(1);
    if (existingSettings.length === 0) {
      await db.insert(restaurantSettings).values({
        name: 'Aurelia Bistro & Grill',
        tagline: 'Contemporary European & Coastal Fine Dining',
        address: '420 Indiranagar 100 Feet Rd, Bengaluru 560038',
        phone: '+91 80 4123 7890',
        email: 'concierge@aureliabistro.in',
        gstNumber: '29AABCA9941B1Z5',
        defaultTaxPercent: '5.00',
        defaultServiceChargePercent: '5.00',
        currencySymbol: '₹',
      });
    }

    const existingCategories = await db.select().from(categories);
    if (existingCategories.length === 0) {
      const insertedCategories = await db
        .insert(categories)
        .values([
          { name: 'Karnataka Specials', displayOrder: 1, description: 'Bengaluru, Mangalorean & Mysuru heritage dishes' },
          { name: 'Indian Classics', displayOrder: 2, description: 'Regional North & South Indian favorites' },
          { name: 'Starters', displayOrder: 3, description: 'Small plates & artisanal appetizers' },
          { name: 'Main Course', displayOrder: 4, description: 'Chef signature entrees & coastal mains' },
          { name: 'Vegetarian', displayOrder: 5, description: 'Plant-forward & artisanal vegetarian plates' },
          { name: 'Non-Vegetarian', displayOrder: 6, description: 'Prime cuts, poultry & seafood' },
          { name: 'Desserts', displayOrder: 7, description: 'Patisserie & traditional Indian sweets' },
          { name: 'Beverages', displayOrder: 8, description: 'Filter kaapi, botanical spritzers & craft pours' },
        ])
        .returning();

      const catMap = new Map(insertedCategories.map((c) => [c.name, c.id]));

      const insertedMenu = await db
        .insert(menuItems)
        .values([
          {
            categoryId: catMap.get('Karnataka Specials')!,
            categoryName: 'Karnataka Specials',
            name: 'Bengaluru Benne Masala Dosa',
            description: 'Crispy butter-roasted rice crepe filled with spiced potato palya, served with coconut chutney, red garlic chutney, and Udupi sambar.',
            price: '180.00',
            imageUrl: '/src/assets/images/dish_masala_dosa_1797210182782.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 12,
          },
          {
            categoryId: catMap.get('Karnataka Specials')!,
            categoryName: 'Karnataka Specials',
            name: 'Mysuru Bisi Bele Bath',
            description: 'Slow-simmered Karnataka lentil and rice medley spiced with roasted Byadgi chillies, tamarind, cashews, crispy boondi, and pure cow ghee.',
            price: '210.00',
            imageUrl: '/src/assets/images/dish_bisi_bele_bath_1797210184461.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 15,
          },
          {
            categoryId: catMap.get('Karnataka Specials')!,
            categoryName: 'Karnataka Specials',
            name: 'Mangalorean Chicken Ghee Roast',
            description: 'Succulent chicken tossed in fiery roasted Kundapur masala and clarified butter, finished with curry leaves and flaky Malabar parotta.',
            price: '460.00',
            imageUrl: '/src/assets/images/dish_ghee_roast_1797210183557.jpg',
            isAvailable: true,
            isVeg: false,
            prepTimeMinutes: 20,
          },
          {
            categoryId: catMap.get('Indian Classics')!,
            categoryName: 'Indian Classics',
            name: 'Old Delhi Butter Chicken & Garlic Naan',
            description: 'Char-grilled tandoori chicken simmered in velvety smoked tomato-fenugreek makhani gravy with blistered garlic butter naan.',
            price: '520.00',
            imageUrl: '/src/assets/images/dish_butter_chicken_1797210183217.jpg',
            isAvailable: true,
            isVeg: false,
            prepTimeMinutes: 20,
          },
          {
            categoryId: catMap.get('Desserts')!,
            categoryName: 'Desserts',
            name: 'Royal Mysuru Ghee Mysore Pak',
            description: 'Melt-in-mouth heirloom gram-flour and pure ghee confection topped with slivered pistachios and rose petals.',
            price: '160.00',
            imageUrl: '/src/assets/images/dish_mysore_pak_1797210183867.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 6,
          },
          {
            categoryId: catMap.get('Beverages')!,
            categoryName: 'Beverages',
            name: 'Chikmagalur Filter Kaapi',
            description: 'Traditional brass davara-tumbler South Indian filter coffee brewed from Chikmagalur Arabica beans and frothed farm milk.',
            price: '95.00',
            imageUrl: '/src/assets/images/dish_filter_kaapi_1797210184672.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 5,
          },
          {
            categoryId: catMap.get('Karnataka Specials')!,
            categoryName: 'Karnataka Specials',
            name: 'Ragi Mudde & Nati Koli Saaru',
            description: 'Steamed finger millet balls paired with rustic Old Mysuru country-chicken pepper curry and fresh coriander.',
            price: '420.00',
            imageUrl: '',
            isAvailable: true,
            isVeg: false,
            prepTimeMinutes: 22,
          },
          {
            categoryId: catMap.get('Karnataka Specials')!,
            categoryName: 'Karnataka Specials',
            name: 'Crispy Maddur Vada & Chutney',
            description: 'Crunchy golden semolina, rice flour, onion, and curry-leaf fritters served with fresh coconut-mint chutney.',
            price: '130.00',
            imageUrl: '',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 10,
          },
          {
            categoryId: catMap.get('Indian Classics')!,
            categoryName: 'Indian Classics',
            name: 'Hyderabadi Saffron Dum Biryani',
            description: 'Long-grain aged basmati rice layered with marinated chicken, caramelized birista onions, saffron milk, and burhani raita.',
            price: '490.00',
            imageUrl: '',
            isAvailable: true,
            isVeg: false,
            prepTimeMinutes: 22,
          },
          {
            categoryId: catMap.get('Karnataka Specials')!,
            categoryName: 'Karnataka Specials',
            name: 'Neer Dosa & Kundapura Veg Curry',
            description: 'Delicate lacy coastal rice crepes served alongside fragrant roasted-coconut Kundapura seasonal vegetable curry.',
            price: '260.00',
            imageUrl: '',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 14,
          },
          {
            categoryId: catMap.get('Starters')!,
            categoryName: 'Starters',
            name: 'Black Truffle Mushroom Arancini',
            description: 'Crispy risotto spheres stuffed with aged fontina, wild porcini, and roasted garlic aioli.',
            price: '420.00',
            imageUrl: '/src/assets/images/dish_truffle_arancini_1797209458768.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 12,
          },
          {
            categoryId: catMap.get('Main Course')!,
            categoryName: 'Main Course',
            name: 'Herb-Crusted Atlantic Salmon',
            description: 'Pan-seared fillet over charred asparagus with saffron beurre blanc and crispy capers.',
            price: '890.00',
            imageUrl: '/src/assets/images/dish_herb_salmon_1797209459092.jpg',
            isAvailable: true,
            isVeg: false,
            prepTimeMinutes: 18,
          },
          {
            categoryId: catMap.get('Vegetarian')!,
            categoryName: 'Vegetarian',
            name: 'Saffron Charred Paneer Medallions',
            description: 'Artisanal cottage cheese glazed in Kashmiri saffron, emerald mint emulsion, and pickled shallots.',
            price: '480.00',
            imageUrl: '/src/assets/images/dish_paneer_tikka_1797209459838.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 15,
          },
          {
            categoryId: catMap.get('Non-Vegetarian')!,
            categoryName: 'Non-Vegetarian',
            name: 'Rosemary Rack of Lamb Chops',
            description: 'Prime seared lamb chops finished with Cabernet reduction, confit garlic, and glazed heirloom carrots.',
            price: '1150.00',
            imageUrl: '/src/assets/images/dish_lamb_chops_1797209460114.jpg',
            isAvailable: true,
            isVeg: false,
            prepTimeMinutes: 22,
          },
          {
            categoryId: catMap.get('Desserts')!,
            categoryName: 'Desserts',
            name: '24K Gold Valrhona Lava Cake',
            description: 'Warm 70% dark chocolate fondant with edible gold leaf and Madagascar vanilla bean gelato.',
            price: '390.00',
            imageUrl: '/src/assets/images/dish_molten_lava_1797209460174.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 14,
          },
          {
            categoryId: catMap.get('Beverages')!,
            categoryName: 'Beverages',
            name: 'Yuzu Rosemary Botanical Spritz',
            description: 'Japanese yuzu juice, tonic botanicals, smoked rosemary sprig, and hand-carved crystal ice.',
            price: '260.00',
            imageUrl: '/src/assets/images/dish_yuzu_spritz_1797209460149.jpg',
            isAvailable: true,
            isVeg: true,
            prepTimeMinutes: 5,
          },
        ])
        .returning();

      await db
        .insert(discounts)
        .values([
          { code: 'GOLD10', name: 'Aurelia Member 10% Off', type: 'PERCENTAGE', value: '10.00', isActive: true },
          { code: 'WELCOME100', name: 'First Table ₹100 Credit', type: 'FIXED', value: '100.00', isActive: true },
          { code: 'CHEF15', name: 'Tasting Privilege 15% Off', type: 'PERCENTAGE', value: '15.00', isActive: true },
        ])
        .onConflictDoNothing({ target: discounts.code });

      const sampleCustomers = await db
        .insert(customers)
        .values([
          { name: 'Ananya Rao', phone: '+91 98450 44012', email: 'ananya.rao@example.in', loyaltyPoints: 240 },
          { name: 'Rohan Malhotra', phone: '+91 98201 77204', email: 'rohan.m@example.in', loyaltyPoints: 180 },
          { name: 'Priya Nair', phone: '+91 98860 11229', email: 'priya.nair@example.in', loyaltyPoints: 95 },
        ])
        .returning();

      // Seed 2 completed orders and 1 pending order so the dashboard immediately reflects real DB records
      const seedOrderSpecs = [
        {
          orderNumber: 'ORD-2026-1001',
          customer: sampleCustomers[0],
          orderType: 'DINE_IN',
          tableNumber: 'T-04',
          status: 'COMPLETED',
          method: 'CARD' as PaymentMethod,
          discountType: 'PERCENTAGE' as DiscountType,
          discountValue: '10.00',
          items: [
            { item: insertedMenu[1], qty: 2 },
            { item: insertedMenu[4], qty: 2 },
            { item: insertedMenu[5], qty: 2 },
          ],
          hoursAgo: 5,
        },
        {
          orderNumber: 'ORD-2026-1002',
          customer: sampleCustomers[1],
          orderType: 'DINE_IN',
          tableNumber: 'T-09',
          status: 'COMPLETED',
          method: 'UPI' as PaymentMethod,
          discountType: 'FIXED' as DiscountType,
          discountValue: '5.00',
          items: [
            { item: insertedMenu[3], qty: 2 },
            { item: insertedMenu[0], qty: 1 },
          ],
          hoursAgo: 2,
        },
        {
          orderNumber: 'ORD-2026-1003',
          customer: sampleCustomers[2],
          orderType: 'TAKEAWAY',
          tableNumber: 'COUNTER',
          status: 'PENDING',
          method: null,
          discountType: 'PERCENTAGE' as DiscountType,
          discountValue: '0.00',
          items: [
            { item: insertedMenu[2], qty: 2 },
            { item: insertedMenu[5], qty: 2 },
          ],
          hoursAgo: 0,
        },
      ];

      for (const spec of seedOrderSpecs) {
        const createdTime = new Date(Date.now() - spec.hoursAgo * 3600 * 1000);
        const [ord] = await db
          .insert(orders)
          .values({
            orderNumber: spec.orderNumber,
            customerId: spec.customer.id,
            customerName: spec.customer.name,
            customerPhone: spec.customer.phone,
            orderType: spec.orderType,
            tableNumber: spec.tableNumber,
            status: spec.status,
            cashierName: 'Aurelia Lead Cashier',
            notes: 'Seeded service order',
            createdAt: createdTime,
            completedAt: spec.status === 'COMPLETED' ? createdTime : null,
          })
          .onConflictDoNothing({ target: orders.orderNumber })
          .returning();

        if (!ord) continue;

        const lineItems = spec.items.map(({ item, qty }) => ({
          orderId: ord.id,
          menuItemId: item.id,
          itemName: item.name,
          unitPrice: item.price,
          quantity: qty,
          lineTotal: fromCents(toCents(item.price) * qty),
        }));

        await db.insert(orderItems).values(lineItems);

        const calc = calculateBillTotals({
          items: lineItems.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
          discountType: spec.discountType,
          discountValue: spec.discountValue,
          taxPercent: '9.00',
          serviceChargePercent: '5.00',
        });

        const [bill] = await db
          .insert(bills)
          .values({
            orderId: ord.id,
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
            createdAt: createdTime,
          })
          .returning();

        if (spec.status === 'COMPLETED' && spec.method) {
          const [payment] = await db
            .insert(payments)
            .values({
              paymentCode: `PAY-${ord.id}-${Date.now().toString().slice(-4)}`,
              billId: bill.id,
              orderId: ord.id,
              method: spec.method,
              amount: calc.grandTotal,
              status: 'PAID',
              transactionRef: `${spec.method}-REF-${1000 + ord.id}`,
              paidAt: createdTime,
            })
            .returning();

          await db.insert(invoices).values({
            invoiceNumber: `INV-2026-${1000 + ord.id}`,
            orderId: ord.id,
            billId: bill.id,
            paymentId: payment.id,
            restaurantName: 'Aurelia Bistro & Grill',
            customerName: spec.customer.name,
            paymentMethod: spec.method,
            grandTotal: calc.grandTotal,
            issuedAt: createdTime,
          });
        }
      }
    }

    seededOnce = true;
  } catch (error) {
    console.error('Database seed check failed:', error);
    throw new Error('Database initialization failed. Please try again.', { cause: error });
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  fullName: string,
  requestedRole?: 'ADMIN' | 'CASHIER',
) {
  try {
    await ensureSeedData();
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const [updated] = await db
        .update(users)
        .set({
          email: email || current.email,
          fullName: fullName || current.fullName,
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated;
    }

    const totalUsers = await db.select({ count: sql<number>`count(*)::int` }).from(users);
    const isFirstUser = (totalUsers[0]?.count ?? 0) === 0;
    const assignedRoleName = isFirstUser ? 'ADMIN' : requestedRole ?? 'CASHIER';

    const roleRows = await db.select().from(roles).where(eq(roles.name, assignedRoleName)).limit(1);
    const roleId = roleRows[0]?.id ?? null;
    const staffCode = `${assignedRoleName === 'ADMIN' ? 'ADM' : 'CSH'}-${String((totalUsers[0]?.count ?? 0) + 1).padStart(3, '0')}`;

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: email || 'staff@aureliabistro.com',
        fullName: fullName || email.split('@')[0] || 'Staff Member',
        roleId,
        roleName: assignedRoleName,
        staffCode,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getFullOrderRecord(orderId: number) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return null;

  const [items, billRows, paymentRows, invoiceRows] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, orderId)),
    db.select().from(bills).where(eq(bills.orderId, orderId)).limit(1),
    db.select().from(payments).where(eq(payments.orderId, orderId)).orderBy(desc(payments.paidAt)),
    db.select().from(invoices).where(eq(invoices.orderId, orderId)).limit(1),
  ]);

  return {
    ...order,
    items,
    bill: billRows[0] ?? null,
    payments: paymentRows,
    invoice: invoiceRows[0] ?? null,
  };
}
