import React, { useState } from 'react';
import { Expense, ExpenseCategory, BudgetConfig, DEFAULT_BUDGET_CONFIG, getBudgetPools } from '../types';
import { Trash2, ShoppingBag, Search, Calendar, ChevronRight, XCircle } from 'lucide-react';

interface ExpenseListProps {
  expenses: Expense[];
  onDeleteExpense: (id: string) => Promise<void>;
  budgetConfig?: BudgetConfig;
}

export default function ExpenseList({ expenses, onDeleteExpense, budgetConfig = DEFAULT_BUDGET_CONFIG }: ExpenseListProps) {
  const [filter, setFilter] = useState<ExpenseCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Format date helper
  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-MY', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const filteredExpenses = expenses
    .filter((e) => {
      const matchCat = filter === 'all' || e.category === filter;
      const matchSearch =
        e.notes.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.amount.toString().includes(searchQuery);
      return matchCat && matchSearch;
    })
    .sort((a, b) => {
      const timeA = a.createdAt ? a.createdAt.toDate().getTime() : 0;
      const timeB = b.createdAt ? b.createdAt.toDate().getTime() : 0;
      return timeB - timeA; // Display newest first
    });

  const totalFilteredSum = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="space-y-4">
      {/* Search and Filters Hub */}
      <div className="space-y-2.5">
        <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 font-display">
          Transaction Records
        </h3>

        {/* Categories Filtering Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-7 gap-1 p-1 bg-slate-100 rounded-xl">
          {(['all', 'food', 'cigarettes', 'fun', 'bills', 'petrol', 'income'] as const).map((cat) => {
            const active = filter === cat;
            return (
              <button
                key={cat}
                onClick={() => setFilter(cat as any)}
                className={`py-1.5 px-0.5 rounded-lg text-[10px] font-semibold transition-all capitalize ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Dynamic Search Box */}
        <div className="relative flex items-center bg-white rounded-xl border border-slate-100 px-3 py-2 shadow-2xs">
          <Search className="h-4 w-4 text-slate-400 mr-2" />
          <input
            type="text"
            placeholder="Search notes or amounts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent border-none text-xs text-slate-700 outline-hidden placeholder-slate-400"
          />
        </div>
      </div>

      {/* Tally Stats Header for Filtered List */}
      <div className="flex items-center justify-between px-1 text-xs">
        <span className="text-slate-400 font-mono">
          Showing {filteredExpenses.length} transaction{filteredExpenses.length !== 1 ? 's' : ''}
        </span>
        <span className="font-semibold text-slate-700 font-mono">
          Subtotal: <span className="text-slate-900 font-bold">RM{totalFilteredSum.toFixed(2)}</span>
        </span>
      </div>

      {/* Transaction Records List */}
      <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
        {filteredExpenses.length > 0 ? (
          filteredExpenses.map((expense) => {
            const activePools = getBudgetPools(budgetConfig);
            const poolDetails = expense.category === 'income' ? { color: '#10B981', label: 'Income' } : activePools[expense.category as ExpenseCategory];
            const expenseDate = expense.createdAt ? expense.createdAt.toDate() : new Date();

            return (
              <div
                key={expense.id}
                id={`expense-row-${expense.id}`}
                className="group flex items-center justify-between rounded-xl border border-slate-50 bg-white p-3 shadow-3xs transition-all hover:bg-slate-50/50 hover:border-slate-100"
              >
                <div className="flex items-center gap-3">
                  {/* Category bullet node */}
                  <div
                    className="h-2 w-2 rounded-full ring-4 ring-offset-2 shrink-0"
                    style={{ 
                      backgroundColor: poolDetails?.color || '#cbd5e1',
                      // @ts-ignore
                      '--tw-ring-color': `${poolDetails?.color || '#cbd5e1'}22`
                    }}
                  />
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                      <span className="line-clamp-1">{expense.notes}</span>
                      {expense.type === 'withdrawal' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 text-red-700 text-[8px] font-bold px-1.5 py-0.5 border border-red-100 shrink-0">
                          Transfer
                        </span>
                      )}
                      {expense.type === 'income' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[8px] font-bold px-1.5 py-0.5 border border-emerald-100 shrink-0">
                          Income
                        </span>
                      )}
                      {expense.type === 'trading_reallocation' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 text-sky-700 text-[8px] font-bold px-1.5 py-0.5 border border-sky-100 shrink-0">
                          Reallocate
                        </span>
                      )}
                    </h4>
                    <p className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
                      <Calendar className="h-2.5 w-2.5" />
                      {formatDate(expenseDate)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className={`block text-xs font-bold font-mono ${expense.type === 'income' || expense.type === 'trading_reallocation' ? 'text-emerald-600' : expense.type === 'withdrawal' ? 'text-red-650' : 'text-slate-900'}`}>
                      {expense.type === 'income' || expense.type === 'trading_reallocation' ? '+' : '-'} RM{Math.abs(expense.amount).toFixed(2)}
                    </span>
                    <span className="block text-[8px] font-semibold uppercase tracking-wider text-slate-400">
                      {expense.category}
                    </span>
                  </div>

                  {/* Delete Trigger Icon */}
                  <button
                    onClick={() => onDeleteExpense(expense.id)}
                    id={`delete-expense-${expense.id}`}
                    title="Remove item"
                    className="rounded-lg p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 active:scale-95 transition-all"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-white/40">
            <XCircle className="h-8 w-8 text-slate-300 mb-2" />
            <h4 className="text-xs font-bold text-slate-600">No transactions recorded</h4>
            <p className="text-[10px] text-slate-400 mt-0.5 max-w-[200px] mx-auto">
              No expenses match your active category or search string.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
