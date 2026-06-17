import React, { useState } from 'react';
import { ExpenseCategory, BudgetConfig, DEFAULT_BUDGET_CONFIG, getBudgetPools } from '../types';
import { Plus, X, Tag } from 'lucide-react';

interface ExpenseFormProps {
  onAddExpense: (data: { amount: number; category: ExpenseCategory | string; notes: string; createdAt: Date; type?: 'expense' | 'withdrawal' | 'income' | 'adjustment' | 'atm_withdrawal'; paymentMethod?: 'card' | 'cash'; quantity?: number; status?: 'pending' | 'cleared'; executionDate?: Date; isPrimaryObligation?: boolean; hasChangeDeficit?: boolean; }) => Promise<void>;
  currentBudget?: any;
  expenses?: any[];
  budgetConfig?: BudgetConfig;
}

const CAT_PRESETS: Record<ExpenseCategory, string[]> = {
  food: ["Lunch 🍛", "Dinner 🍲", "Breakfast ☕", "Groceries 🛒", "Snack 🍟"],
  cigarettes: ["Pack 🚬", "Loose 🚬", "Lighter 🔥"],
  fun: ["Cinema 🍿", "Drinks 🍺", "Subscription 📺", "Coffee ☕", "Shopping 🛍️"],
  bills: ["Electricity ⚡", "Water Bill 💧", "Astro/Wifi 🌐", "Mobile Phone 📱", "Rent 🏠"],
  petrol: ["RON95 ⛽", "RON97 ⛽", "Diesel ⛽", "Toll 🛣️", "Parking 🅿️"],
};

export default function ExpenseForm({ onAddExpense, currentBudget, expenses = [], budgetConfig = DEFAULT_BUDGET_CONFIG }: ExpenseFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | string>('food');
  const [isPrimaryObligation, setIsPrimaryObligation] = useState(false);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash'>('card');
  const [customDate, setCustomDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Collect any custom categories
  const customCategoriesSet = new Set<string>();
  if (currentBudget?.customCategoryName && currentBudget.customCategoryName.trim() !== '') {
    customCategoriesSet.add(currentBudget.customCategoryName.trim());
  }
  expenses.forEach((e) => {
    if (
      e.category &&
      e.category !== 'income' &&
      !['food', 'cigarettes', 'fun', 'bills', 'petrol'].includes(e.category)
    ) {
      customCategoriesSet.add(e.category);
    }
  });
  const customCategories = Array.from(customCategoriesSet);

  const activePresets = (CAT_PRESETS[category as ExpenseCategory] || ["Gift 🎁", "Special 🌟", "Other 📦"]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid amount greater than RM0.');
      return;
    }

    if (!notes.trim()) {
      setError('Please add a short note describing the expense.');
      return;
    }

    setIsSubmitting(true);
    try {
      const expenseDate = customDate ? new Date(customDate) : new Date(); // Fallback true local current date
      await onAddExpense({
        amount: parsedAmount,
        category,
        notes: notes.trim(),
        createdAt: expenseDate,
        paymentMethod,
        isPrimaryObligation: category === 'bills' ? isPrimaryObligation : undefined,
      });

      // Reset form upon success
      setAmount('');
      setNotes('');
      setCustomDate('');
      setIsPrimaryObligation(false);
      setIsOpen(false);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Something went wrong while logging your transaction.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectPreset = (preset: string) => {
    setNotes(preset);
  };

  return (
    <>
      {/* Absolute Bottom Floating Log Trigger */}
      <div className="fixed bottom-6 left-1/2 z-30 -translate-x-1/2">
        <button
          onClick={() => setIsOpen(true)}
          id="trigger-add-expense-modal"
          className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-xl shadow-slate-900/30 hover:bg-slate-800 transition-all hover:scale-105 active:scale-95"
        >
          <Plus className="h-5 w-5" />
          <span>Add Expense</span>
        </button>
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in">
          <div 
            id="expense-form-container"
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-100 animate-slide-up"
          >
            {/* Form Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="font-display text-base font-bold text-slate-800">
                Log New Spend
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                id="close-expense-modal"
                className="rounded-full p-1.5 hover:bg-slate-50 text-slate-400 hover:text-slate-600 transition-all"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Form Action */}
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {error && (
                <div className="rounded-xl bg-red-50 p-3 text-xs text-red-600 border border-red-100 font-medium">
                  {error}
                </div>
              )}

              {/* Amount Field Input */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono font-bold uppercase text-slate-400">
                  Amount (RM)
                </label>
                <div className="relative rounded-xl border border-slate-200 focus-within:border-slate-800 transition-colors bg-slate-50 focus-within:bg-white overflow-hidden flex items-center">
                  <span className="pl-3.5 text-base font-bold font-mono text-slate-400">RM</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    autoFocus
                    className="w-full border-none bg-transparent py-3 pl-1.5 pr-4 text-base font-bold font-mono outline-hidden text-slate-800"
                  />
                </div>
              </div>

              {/* Category selector */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono font-bold uppercase text-slate-400 block">
                  Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(['food', 'cigarettes', 'fun', 'bills', 'petrol'] as ExpenseCategory[]).map((cat) => {
                    const active = category === cat;
                    const pool = getBudgetPools(budgetConfig)[cat];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCategory(cat);
                          if (cat !== 'bills') setIsPrimaryObligation(false);
                        }}
                        className={`py-2 px-1 rounded-xl text-xs font-semibold border flex flex-col items-center gap-1 transition-all ${
                          active
                            ? `border-slate-800 bg-slate-900/5 text-slate-800`
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-500'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: pool.color }} />
                        <span className="capitalize">{cat}</span>
                      </button>
                    );
                  })}

                  {/* Render Custom Categories as Selectable Buttons */}
                  {customCategories.map((customCat) => {
                    const active = category === customCat;
                    return (
                      <button
                        key={customCat}
                        type="button"
                        onClick={() => {
                          setCategory(customCat);
                          setIsPrimaryObligation(false);
                        }}
                        className={`py-2 px-1 rounded-xl text-xs font-semibold border flex flex-col items-center gap-1 transition-all truncate ${
                          active
                            ? `border-slate-800 bg-slate-900/5 text-slate-800 font-bold`
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-500'
                        }`}
                        title={customCat}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-violet-600" />
                        <span className="capitalize truncate max-w-[70px] text-[10px]">{customCat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Obligation Lock Checkbox for Bills */}
              {category === 'bills' && (
                <div className="pt-1">
                  <label className="flex items-center gap-2.5 p-3 bg-amber-50/50 border border-amber-100/60 rounded-xl cursor-pointer hover:bg-amber-50 transition-colors group">
                    <div className="relative flex items-center justify-center">
                      <input 
                        type="checkbox" 
                        checked={isPrimaryObligation} 
                        onChange={(e) => setIsPrimaryObligation(e.target.checked)} 
                        className="peer appearance-none w-5 h-5 border-2 border-amber-200 rounded-md checked:bg-amber-500 checked:border-amber-500 transition-all cursor-pointer" 
                      />
                      <svg className="absolute w-3 h-3 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" viewBox="0 0 14 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M1 5L5 9L13 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[11px] font-bold text-amber-800 group-hover:text-amber-900">Mark as Primary Monthly Obligation</span>
                      <span className="text-[9px] text-amber-600/80 font-medium">Logs this as 'Monthly Bills Paid' securely under pacing limits</span>
                    </div>
                  </label>
                </div>
              )}

              {/* Notes Section & Quick Presets */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-mono font-bold uppercase text-slate-400">
                    Notes / Description
                  </label>
                  <span className="text-[10px] text-slate-400">Select tag below</span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. Mamak Lunch, Pack of 20, Cinema..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={120}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-800 transition-colors py-2.5 px-3.5 text-xs outline-hidden text-slate-800"
                />

                {/* Tags Suggestions panel */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activePresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => selectPreset(preset)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white py-1 px-2 text-[10px] text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                      <Tag className="h-2.5 w-2.5 text-slate-400" />
                      <span>{preset}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Method Option */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono font-bold uppercase text-slate-400 block">
                  Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all outline-hidden cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'border-slate-800 bg-slate-900 border-slate-900 text-emerald-400 font-bold'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600'
                    }`}
                  >
                    <span>Digital Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all outline-hidden cursor-pointer ${
                      paymentMethod === 'cash'
                        ? 'border-slate-800 bg-slate-900 border-slate-900 text-amber-400 font-bold'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600'
                    }`}
                  >
                    <span>Physical Cash</span>
                  </button>
                </div>
              </div>

              {/* CreatedAt optional calendar overriders */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono font-bold uppercase text-slate-400">
                  Transaction Date
                </label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-800 transition-colors py-2 px-3.5 text-xs outline-hidden text-slate-800"
                />
              </div>

              {/* Submission button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-slate-900 py-3 text-xs font-bold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 mt-2 cursor-pointer"
              >
                {isSubmitting ? 'Logging...' : 'Save Spend'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
