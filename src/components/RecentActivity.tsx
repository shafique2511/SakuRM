import React, { useState } from 'react';
import { Expense } from '../types';
import { Trash2, AlertCircle } from 'lucide-react';
import { exportLedgerToCSV } from '../utils/exportCSV';

interface RecentActivityProps {
  expenses: Expense[];
  onDeleteExpense: (id: string) => Promise<void>;
}

export default function RecentActivity({ expenses, onDeleteExpense }: RecentActivityProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  
  // Sort by createdAt descending and take top 5
  const recentExpenses = [...expenses]
    .sort((a, b) => {
      const dateA = a.createdAt ? a.createdAt.toDate().getTime() : 0;
      const dateB = b.createdAt ? b.createdAt.toDate().getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 5);

  if (recentExpenses.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-400">
          Recent Activity Stream
        </h3>
        <button
          onClick={() => exportLedgerToCSV(expenses)}
          className="text-[10px] font-mono tracking-wide font-bold text-emerald-500 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100 hover:bg-emerald-100 transition-colors"
        >
          Export Ledger to CSV
        </button>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white shadow-3xs overflow-hidden">
        <ul className="divide-y divide-slate-50">
          {recentExpenses.map((expense) => {
            const isConfirming = confirmDeleteId === expense.id;
            const expDate = expense.createdAt ? expense.createdAt.toDate() : new Date();
            
            return (
              <li key={expense.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50/50 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold font-display capitalize text-slate-800">
                        {expense.category}
                      </span>
                      {expense.type === 'income' && (
                        <span className="text-[8px] uppercase tracking-wider font-bold bg-emerald-100 text-emerald-600 px-1.5 py-0.5 rounded-sm">
                          Income
                        </span>
                      )}
                      {expense.type === 'trading_reallocation' && (
                        <span className="text-[8px] uppercase tracking-wider font-bold bg-sky-100 text-sky-600 px-1.5 py-0.5 rounded-sm">
                          Reallocate
                        </span>
                      )}
                      {expense.type === 'withdrawal' && (
                        <span className="text-[8px] uppercase tracking-wider font-bold bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded-sm">
                          Vault
                        </span>
                      )}
                      {expense.type === 'adjustment' && (
                        <span className="text-[8px] uppercase tracking-wider font-bold bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded-sm">
                          Adjust
                        </span>
                      )}
                      {expense.type === 'atm_withdrawal' && (
                        <span className="text-[8px] uppercase tracking-wider font-bold bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded-sm">
                          ATM Switch
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {expense.notes || 'No description'} • {expDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`text-sm font-display font-black tracking-tight ${
                    expense.type === 'income' || expense.type === 'trading_reallocation' ? 'text-emerald-500' : 
                    expense.type === 'atm_withdrawal' ? 'text-slate-500' : 'text-slate-900'
                  }`}>
                    {expense.type === 'income' || expense.type === 'trading_reallocation' ? '+' : expense.type === 'atm_withdrawal' ? '↔' : '-'}RM{Math.abs(expense.amount).toFixed(2)}
                  </span>
                  
                  {isConfirming ? (
                    <div className="flex items-center gap-1 animate-fade-in bg-rose-50 p-1 rounded-lg border border-rose-100">
                      <AlertCircle className="h-3 w-3 text-rose-500" />
                      <button
                        onClick={() => onDeleteExpense(expense.id)}
                        className="text-[9px] font-bold text-rose-600 hover:text-rose-700 uppercase px-1"
                      >
                        Confirm
                      </button>
                      <span className="text-rose-200">|</span>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[9px] font-bold text-slate-500 hover:text-slate-700 uppercase px-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(expense.id)}
                      className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
