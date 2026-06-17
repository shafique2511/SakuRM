import { Expense } from '../types';

export function exportLedgerToCSV(expenses: Expense[]) {
  if (!expenses || expenses.length === 0) return;

  const headers = ['ID', 'Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Notes'];
  
  const rows = expenses.map(expense => {
    const dateStr = expense.createdAt ? expense.createdAt.toDate().toISOString() : new Date().toISOString();
    return [
      expense.id,
      dateStr,
      expense.type || 'expense',
      expense.category,
      expense.amount.toFixed(2),
      expense.paymentMethod || 'card',
      `"${(expense.notes || '').replace(/"/g, '""')}"` // Escape quotes for CSV
    ];
  });

  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const dateSuffix = new Date().toISOString().split('T')[0];
  link.setAttribute('download', `wallet_ledger_${dateSuffix}.csv`);
  link.style.visibility = 'hidden';
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
