import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { computeSummary } from '@/lib/finance';
import { formatCurrency } from '@/lib/utils';
import type { Category, PaymentMethod, Transaction } from '@/types/finance';

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  // Neutralize CSV formula injection in Excel/Sheets
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateTransactionsCsv(
  transactions: Transaction[],
  categories: Category[],
  paymentMethods: PaymentMethod[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(paymentMethods.map((p) => [p.id, p.name]));

  const headers = [
    'Date',
    'Type',
    'Title',
    'Category',
    'Payment Method',
    'Amount',
    'Sync Status',
    'Note',
  ];

  const rows = transactions
    .filter((t) => !t.deletedAt)
    .map((t) => [
      t.occurredOn,
      t.type,
      t.title,
      t.categoryId ? (catMap.get(t.categoryId) ?? 'Uncategorized') : 'Uncategorized',
      t.paymentMethodId ? (pmMap.get(t.paymentMethodId) ?? 'Unspecified') : 'Unspecified',
      t.amount.toFixed(2),
      t.syncStatus,
      t.note,
    ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');
}

export function downloadCsvReport(
  transactions: Transaction[],
  categories: Category[],
  paymentMethods: PaymentMethod[],
  filename = 'fintrack-report.csv'
): void {
  const csv = generateTransactionsCsv(transactions, categories, paymentMethods);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadPdfReport(
  transactions: Transaction[],
  categories: Category[],
  paymentMethods: PaymentMethod[],
  options: {
    currency: string;
    monthLabel: string;
    filename?: string;
  }
): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(paymentMethods.map((p) => [p.id, p.name]));
  const active = transactions.filter((t) => !t.deletedAt);
  const summary = computeSummary(active, options.monthLabel);

  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text('FinTrack Financial Report', 14, 20);
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Generated: ${new Date().toLocaleDateString()} | Period: ${options.monthLabel}`, 14, 27);

  doc.setTextColor(20);
  doc.setFontSize(11);
  doc.text(
    `Income: ${formatCurrency(summary.totalIncome, options.currency)}   |   Expenses: ${formatCurrency(summary.totalExpenses, options.currency)}   |   Net Balance: ${formatCurrency(summary.totalBalance, options.currency)}`,
    14,
    36
  );

  autoTable(doc, {
    startY: 44,
    head: [['Date', 'Type', 'Title', 'Category', 'Method', 'Amount']],
    body: active.map((t) => [
      t.occurredOn,
      t.type.toUpperCase(),
      t.title,
      t.categoryId ? (catMap.get(t.categoryId) ?? 'Uncategorized') : 'Uncategorized',
      t.paymentMethodId ? (pmMap.get(t.paymentMethodId) ?? 'Unspecified') : 'Unspecified',
      formatCurrency(t.amount, options.currency),
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [37, 99, 235] },
  });

  doc.save(options.filename ?? `fintrack-report-${options.monthLabel}.pdf`);
}
