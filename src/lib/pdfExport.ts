import { jsPDF } from 'jspdf';
import type { OrderRecord, ReportsPayload, RestaurantSettings } from '../types/pos';

export function downloadOrderInvoicePdf(
  order: OrderRecord,
  settings: RestaurantSettings | null,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const rawSym = settings?.currencySymbol ?? '₹';
  const currency = rawSym === '₹' ? 'Rs. ' : rawSym;
  const restaurantName = settings?.name ?? 'Aurelia Bistro & Grill';
  const address = settings?.address ?? '420 Indiranagar 100 Feet Rd, Bengaluru 560038';
  const phone = settings?.phone ?? '+91 80 4123 7890';
  const gstNumber = settings?.gstNumber ?? '29AABCA9941B1Z5';

  let y = 52;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(restaurantName, 48, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  y += 18;
  doc.text(address, 48, y);
  y += 14;
  doc.text(`Tel: ${phone}   |   Tax ID: ${gstNumber}`, 48, y);

  // Invoice header block on right
  const invoiceNo = order.invoice?.invoiceNumber ?? `DRAFT-${order.orderNumber}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(180, 134, 24);
  doc.text('TAX INVOICE', 547, 52, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Invoice: ${invoiceNo}`, 547, 70, { align: 'right' });
  doc.text(`Order: ${order.orderNumber}`, 547, 84, { align: 'right' });
  doc.text(
    `Date: ${new Date(order.invoice?.issuedAt ?? order.createdAt).toLocaleString()}`,
    547,
    98,
    { align: 'right' },
  );

  y += 28;
  doc.setDrawColor(203, 213, 225);
  doc.line(48, y, 547, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Billed To:', 48, y);
  doc.text('Service Details:', 320, y);

  doc.setFont('helvetica', 'normal');
  y += 16;
  doc.text(order.customerName, 48, y);
  doc.text(
    `${order.orderType === 'DINE_IN' ? 'Dine-In' : 'Takeaway'} · Table ${order.tableNumber}`,
    320,
    y,
  );
  y += 14;
  doc.text(order.customerPhone || 'Walk-in Guest', 48, y);
  doc.text(
    `Payment: ${order.payments[0]?.method ?? order.invoice?.paymentMethod ?? 'Pending'}`,
    320,
    y,
  );

  y += 26;
  // Table header
  doc.setFillColor(15, 23, 42);
  doc.rect(48, y, 499, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Item Description', 58, y + 16);
  doc.text('Qty', 350, y + 16, { align: 'right' });
  doc.text('Unit Price', 445, y + 16, { align: 'right' });
  doc.text('Amount', 537, y + 16, { align: 'right' });

  y += 38;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);

  for (const item of order.items) {
    doc.text(item.itemName, 58, y);
    doc.text(String(item.quantity), 350, y, { align: 'right' });
    doc.text(`${currency}${Number(item.unitPrice).toFixed(2)}`, 445, y, { align: 'right' });
    doc.text(`${currency}${Number(item.lineTotal).toFixed(2)}`, 537, y, { align: 'right' });
    y += 20;
    if (y > 720) {
      doc.addPage();
      y = 52;
    }
  }

  y += 8;
  doc.setDrawColor(226, 232, 240);
  doc.line(300, y, 547, y);
  y += 20;

  const bill = order.bill;
  if (bill) {
    const summaryRows: Array<[string, string]> = [
      ['Subtotal', `${currency}${Number(bill.subtotal).toFixed(2)}`],
      [
        `Discount (${bill.discountType === 'PERCENTAGE' ? `${Number(bill.discountValue).toFixed(0)}%` : 'Fixed'})`,
        `-${currency}${Number(bill.discountAmount).toFixed(2)}`,
      ],
      ['Taxable Amount', `${currency}${Number(bill.taxableAmount).toFixed(2)}`],
      [`GST (${Number(bill.taxPercent).toFixed(1)}%)`, `${currency}${Number(bill.taxAmount).toFixed(2)}`],
      [
        `Service Charge (${Number(bill.serviceChargePercent).toFixed(1)}%)`,
        `${currency}${Number(bill.serviceChargeAmount).toFixed(2)}`,
      ],
    ];

    doc.setFontSize(10);
    for (const [label, val] of summaryRows) {
      doc.setTextColor(71, 85, 105);
      doc.text(label, 310, y);
      doc.setTextColor(15, 23, 42);
      doc.text(val, 537, y, { align: 'right' });
      y += 18;
    }

    y += 6;
    doc.setDrawColor(15, 23, 42);
    doc.line(300, y, 547, y);
    y += 22;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('Grand Total', 310, y);
    doc.text(`${currency}${Number(bill.grandTotal).toFixed(2)}`, 537, y, { align: 'right' });
  }

  if (order.payments[0]?.transactionRef) {
    y += 30;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Transaction Reference: ${order.payments[0].transactionRef}`, 48, y);
  }

  y += 34;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Thank you for dining with us. Please retain this invoice for your records.', 48, y);

  doc.save(`${invoiceNo}.pdf`);
}

export function downloadSalesReportPdf(
  reports: ReportsPayload,
  settings: RestaurantSettings | null,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const currency = settings?.currencySymbol ?? '$';
  const restaurantName = settings?.name ?? 'Aurelia Bistro & Grill';

  let y = 48;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(`${restaurantName} — Financial & Sales Report`, 48, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 48, y);

  y += 24;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Revenue Summary', 48, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const kpis = [
    `Daily Sales: ${currency}${reports.summary.dailySales}`,
    `Weekly Sales: ${currency}${reports.summary.weeklySales}`,
    `Monthly Sales: ${currency}${reports.summary.monthlySales}`,
    `Total Revenue: ${currency}${reports.summary.totalRevenue}`,
    `Total Discounts: ${currency}${reports.summary.totalDiscounts}`,
    `Total Tax Collected: ${currency}${reports.summary.totalTaxCollected}`,
  ];
  for (const line of kpis) {
    doc.text(line, 48, y);
    y += 16;
  }

  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Order History Ledger', 48, y);
  y += 16;

  doc.setFontSize(8.5);
  doc.text('Order #', 48, y);
  doc.text('Customer', 155, y);
  doc.text('Status', 285, y);
  doc.text('Method', 360, y);
  doc.text('Discount', 445, y, { align: 'right' });
  doc.text('Total', 540, y, { align: 'right' });
  y += 8;
  doc.line(48, y, 545, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  for (const row of reports.orderHistory.slice(0, 32)) {
    doc.text(row.orderNumber, 48, y);
    doc.text(row.customerName.slice(0, 22), 155, y);
    doc.text(row.status, 285, y);
    doc.text(row.paymentMethod, 360, y);
    doc.text(`${currency}${row.discountAmount}`, 445, y, { align: 'right' });
    doc.text(`${currency}${row.grandTotal}`, 540, y, { align: 'right' });
    y += 16;
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
  }

  doc.save(`aurelia-sales-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadReportsCsv(reports: ReportsPayload): void {
  const headers = [
    'Order Number',
    'Customer',
    'Order Type',
    'Status',
    'Subtotal',
    'Discount',
    'Tax',
    'Grand Total',
    'Payment Method',
    'Date',
  ];
  const rows = reports.orderHistory.map((r) => [
    r.orderNumber,
    `"${r.customerName.replace(/"/g, '""')}"`,
    r.orderType,
    r.status,
    r.subtotal,
    r.discountAmount,
    r.taxAmount,
    r.grandTotal,
    r.paymentMethod,
    new Date(r.createdAt).toISOString(),
  ]);

  const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `aurelia-orders-report-${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
