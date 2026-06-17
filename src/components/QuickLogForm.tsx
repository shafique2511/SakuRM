import React, { useState } from 'react';
import { ExpenseCategory, Expense, BudgetConfig, DEFAULT_BUDGET_CONFIG, getBudgetPools } from '../types';
import { Sparkles, Utensils, Flame, CheckCircle, Smartphone, Info, Loader2, Plus, Zap, Landmark, Receipt, Tag, Car } from 'lucide-react';
import { addPendingClaim } from '../services/expenseService';

interface QuickLogFormProps {
  expenses?: Expense[];
  onAddExpense: (data: { amount: number; category: ExpenseCategory | string; notes: string; createdAt: Date; type?: 'expense' | 'withdrawal' | 'income' | 'adjustment' | 'atm_withdrawal'; paymentMethod?: 'card' | 'cash'; quantity?: number; status?: 'pending' | 'cleared'; executionDate?: Date; isPrimaryObligation?: boolean; hasChangeDeficit?: boolean; }) => Promise<void>;
  onOpenWithdrawal?: () => void;
  currentBudget?: any;
  budgetConfig?: BudgetConfig;
  uid?: string;
  onRefreshPendingClaims?: (userIdStr?: string) => Promise<void>;
}

export default function QuickLogForm({
  onAddExpense,
  expenses = [],
  onOpenWithdrawal,
  currentBudget,
  budgetConfig = DEFAULT_BUDGET_CONFIG,
  uid = 'simulated-guest-uid',
  onRefreshPendingClaims
}: QuickLogFormProps) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | string>('food');
  const [isPrimaryObligation, setIsPrimaryObligation] = useState(false);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash'>('card');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isNotesFocused, setIsNotesFocused] = useState(false);

  // Company reimbursable toggle for Petrol
  const [isReimbursable, setIsReimbursable] = useState(false);

  // Unlocked custom category milestone spaces state
  const [unlockedGoals, setUnlockedGoals] = useState<string[]>([]);
  React.useEffect(() => {
    const cached = localStorage.getItem('saku_unlocked_goals');
    if (cached) {
      setUnlockedGoals(JSON.parse(cached));
    }

    const handleUnlockedChange = () => {
      const updated = localStorage.getItem('saku_unlocked_goals');
      if (updated) {
        setUnlockedGoals(JSON.parse(updated));
      }
    };
    window.addEventListener('unlocked_goals_changed', handleUnlockedChange);
    return () => {
      window.removeEventListener('unlocked_goals_changed', handleUnlockedChange);
    };
  }, []);

  // Continuous background listener calculations for Food and Fun pacing alerts
  const [weeklyFoodRemaining, setWeeklyFoodRemaining] = useState<number>(0);
  const [weeklyFunRemaining, setWeeklyFunRemaining] = useState<number>(0);

  const baselineFoodAllocation = ((budgetConfig?.food_base ?? 600) / 4);
  const baselineFunAllocation = ((budgetConfig?.fun_base ?? 300) / 4);

  React.useEffect(() => {
    const calculateWeeksRemaining = () => {
      const getStartOfWeekLocal = (d: Date) => {
        const date = new Date(d);
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1);
        const result = new Date(date.setDate(diff));
        result.setHours(0, 0, 0, 0);
        return result;
      };

      const localNow = new Date();
      const currentWeekStartLocal = getStartOfWeekLocal(localNow);

      const lockedFood = currentBudget?.foodAlloc || budgetConfig?.food_base || 600;
      const lockedCigs = currentBudget?.cigsAlloc || budgetConfig?.cigs_base || 200;
      const lockedFun = currentBudget?.funBaseAlloc || budgetConfig?.fun_base || 300;
      const lockedBills = currentBudget?.billsAlloc || budgetConfig?.bills_base || 200;
      const lockedPetrol = currentBudget?.petrolAlloc || budgetConfig?.petrol_base || 200;

      const lockedMonthConfigLocal: BudgetConfig = {
        food_base: lockedFood,
        cigs_base: lockedCigs,
        fun_base: lockedFun,
        bills_base: lockedBills,
        petrol_base: lockedPetrol,
      };
      
      const lockedPoolsLocal = getBudgetPools(lockedMonthConfigLocal);

      const midWeekDiffLocal: Record<ExpenseCategory, number> = {
        food: Math.max(0, (budgetConfig?.food_base || 600) - lockedFood),
        cigarettes: Math.max(0, (budgetConfig?.cigs_base || 200) - lockedCigs),
        fun: Math.max(0, (budgetConfig?.fun_base || 300) - lockedFun),
        bills: Math.max(0, (budgetConfig?.bills_base || 200) - lockedBills),
        petrol: Math.max(0, (budgetConfig?.petrol_base ?? 200) - lockedPetrol),
      };

      let startMondayLocal = getStartOfWeekLocal(new Date());
      if (expenses && expenses.length > 0) {
        expenses.forEach(e => {
          const d = e.createdAt ? e.createdAt.toDate() : new Date();
          const mon = getStartOfWeekLocal(d);
          if (mon < startMondayLocal) {
            startMondayLocal = mon;
          }
        });
      }

      const categoryPoolsChainLocal: Record<ExpenseCategory, number> = {
        food: 0,
        cigarettes: 0,
        fun: 0,
        bills: 0,
        petrol: 0
      };

      let ptrLocal = new Date(startMondayLocal);
      while (ptrLocal < currentWeekStartLocal) {
        const wStart = new Date(ptrLocal);
        const wEnd = new Date(ptrLocal.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

        const categories = ['food', 'cigarettes', 'fun', 'bills', 'petrol'] as ExpenseCategory[];
        categories.forEach(cat => {
          const weeklySpentLocal = expenses
            .filter(e => {
              const d = e.createdAt ? e.createdAt.toDate() : new Date();
              return e.category === cat && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && d >= wStart && d <= wEnd;
            })
            .reduce((sum, e) => sum + e.amount, 0);

          const baseWeekly = lockedPoolsLocal[cat].weeklyTarget;
          const prevRollover = categoryPoolsChainLocal[cat];
          const totalWeeklyLimit = baseWeekly + prevRollover;
          const surplusLeft = totalWeeklyLimit - weeklySpentLocal;

          categoryPoolsChainLocal[cat] = surplusLeft;
        });

        ptrLocal = new Date(ptrLocal.getTime() + 7 * 24 * 60 * 60 * 1000);
      }

      // Food remaining in present week
      const foodWeeklyTarget = lockedPoolsLocal.food.weeklyTarget;
      const foodRollover = categoryPoolsChainLocal.food || 0;
      const foodLimit = foodWeeklyTarget + foodRollover + midWeekDiffLocal.food;
      const foodWeeklySpent = expenses
        .filter(e => {
          const d = e.createdAt ? e.createdAt.toDate() : new Date();
          return e.category === 'food' && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && d >= currentWeekStartLocal;
        })
        .reduce((sum, e) => sum + e.amount, 0);
      setWeeklyFoodRemaining(foodLimit - foodWeeklySpent);

      // Fun remaining in present week
      const funWeeklyTarget = lockedPoolsLocal.fun.weeklyTarget;
      const funRollover = categoryPoolsChainLocal.fun || 0;
      const funLimit = funWeeklyTarget + funRollover + midWeekDiffLocal.fun;
      const funWeeklySpent = expenses
        .filter(e => {
          const d = e.createdAt ? e.createdAt.toDate() : new Date();
          return e.category === 'fun' && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && d >= currentWeekStartLocal;
        })
        .reduce((sum, e) => sum + e.amount, 0);
      setWeeklyFunRemaining(funLimit - funWeeklySpent);
    };

    calculateWeeksRemaining();

    const intervalId = setInterval(calculateWeeksRemaining, 4000);
    return () => clearInterval(intervalId);
  }, [expenses, budgetConfig, currentBudget]);

  // Collect dynamic custom categories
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

  // Compute locked categories
  const lockedCategories = new Set<string>();
  customCategories.forEach((catName) => {
    let initialAlloc = currentBudget?.customCategoryAllocs?.[catName] || 0;
    if (catName === currentBudget?.customCategoryName && !currentBudget?.customCategoryAllocs?.[catName]) {
      initialAlloc += (currentBudget.customCategoryAlloc || 0);
    }
    const totalSpentInHistory = expenses
      .filter((e) => e.category === catName && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && e.type !== 'adjustment')
      .reduce((sum, e) => sum + e.amount, 0);

    const balanceLeft = initialAlloc - totalSpentInHistory;
    const targetGoal = currentBudget?.customCategoryTargets?.[catName] || 0;
    const isSavingsGoal = targetGoal > 0;
    const isGoalAchieved = isSavingsGoal && balanceLeft >= targetGoal;

    if (isGoalAchieved && !unlockedGoals.includes(catName)) {
      lockedCategories.add(catName);
    }
  });

  // Safe category rollback if currently selected is locked
  React.useEffect(() => {
    if (lockedCategories.has(category)) {
      setCategory('food');
    }
  }, [lockedCategories, category]);

  React.useEffect(() => {
    if (category !== 'petrol') {
      setIsReimbursable(false);
    }
  }, [category]);

  // Feature 2: Variable Price Cigarette Quick-Counter state
  const [overridePrice, setOverridePrice] = useState('');
  const [isCigaretteSubmitting, setIsCigaretteSubmitting] = useState(false);
  const defaultCigarettePrice = 12.50;

  // Calculatete cigarettes smoked this month (current month/year)
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();

  const boxesSmokedThisMonth = expenses
    .filter((e) => {
      const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
      return e.category === 'cigarettes' && expDate.getFullYear() === currentYear && expDate.getMonth() === currentMonth;
    })
    .reduce((sum, e) => sum + (e.quantity || 0), 0);

  // Cigarette quick log execution
  const handleCigaretteQuickLog = async (e: React.MouseEvent) => {
    e.preventDefault();
    setError(null);
    setToastMessage(null);
    setIsCigaretteSubmitting(true);

    const targetPrice = overridePrice.trim() ? parseFloat(overridePrice) : defaultCigarettePrice;
    if (isNaN(targetPrice) || targetPrice <= 0) {
      setError('Please enter a valid override price.');
      setIsCigaretteSubmitting(false);
      return;
    }

    try {
      const isOverride = overridePrice.trim() !== '';
      await onAddExpense({
        amount: targetPrice,
        category: 'cigarettes',
        notes: isOverride ? `1 Box (Override: RM${targetPrice.toFixed(2)})` : '1 Box (Default)',
        createdAt: new Date(),
        paymentMethod,
        quantity: 1,
      });

      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]);
      }

      setToastMessage(`Logged 1 Box for RM${targetPrice.toFixed(2)} to SMOKES!`);
      setOverridePrice(''); // Clear override field

      setTimeout(() => {
        setToastMessage(null);
      }, 3500);
    } catch (err: any) {
      setError(err?.message || 'Error occurred while logging cigarettes.');
    } finally {
      setIsCigaretteSubmitting(false);
    }
  };

  // Quick badge logging helper
  const handleQuickBadgeLog = async (badgeAmount: number, badgeCategory: string, badgeNotes: string) => {
    setError(null);
    setToastMessage(null);
    setIsSubmitting(true);
    try {
      await onAddExpense({
        amount: badgeAmount,
        category: badgeCategory,
        notes: badgeNotes,
        createdAt: new Date(),
        paymentMethod,
      });

      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]);
      }

      setToastMessage(`Logged RM${badgeAmount.toFixed(2)} to ${badgeCategory.toUpperCase()}!`);

      // Reset form controls as well if they correspond to the quick logged category
      setAmount('');
      setNotes('');

      setTimeout(() => {
        setToastMessage(null);
      }, 3500);
    } catch (err: any) {
      setError(err?.message || 'Error occurred while saving transaction via shortcut.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setToastMessage(null);

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid spent amount.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Direct call to database add service
      // Optional notes fallback to standard description if kept empty
      const resolvedNotes = notes.trim() || `${category.charAt(0).toUpperCase() + category.slice(1)} Outing`;

      if (category === 'petrol' && isReimbursable) {
        await addPendingClaim(uid, parsedAmount, resolvedNotes);
        if (onRefreshPendingClaims) {
          await onRefreshPendingClaims();
        }
        setToastMessage(`Successful: Routed RM${parsedAmount.toFixed(2)} to Pending Claims!`);
      } else {
        await onAddExpense({
          amount: parsedAmount,
          category,
          notes: resolvedNotes,
          createdAt: new Date(), // Standardized around dynamic local current date
          paymentMethod,
          isPrimaryObligation: category === 'bills' ? isPrimaryObligation : undefined,
        });
        setToastMessage(`Logged RM${parsedAmount.toFixed(2)} to ${category.toUpperCase()}!`);
      }

      // Visual success / simulated haptic feedback
      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]); // Haptic pulse
      }
      
      // Reset form controls
      setAmount('');
      setNotes('');
      setIsPrimaryObligation(false);
      setIsReimbursable(false);
      
      // Auto fade toast
      setTimeout(() => {
        setToastMessage(null);
      }, 3500);

    } catch (err: any) {
      setError(err?.message || 'Error occurred while saving transaction.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Container header context */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 font-display flex items-center gap-1.5">
          <Smartphone className="h-3.5 w-3.5 text-slate-500" />
          Thumb-First Quick Logger
        </h3>
        <span className="text-[10px] font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 dark:text-slate-400 px-2 py-0.5 rounded-md">
          Mobile Optimized
        </span>
      </div>

      {/* Main Form Box (Minimalist dark mode theme) */}
      <div className="rounded-2xl bg-slate-950 border border-slate-850 p-5 text-slate-100 shadow-xl relative overflow-hidden">
        {/* Toast Notifier */}
        {toastMessage && (
          <div className="absolute top-4 left-4 right-4 z-20 flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-300 font-medium animate-fade-in">
            <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400 font-medium">
              {error}
            </div>
          )}

          {/* 1. Large Amount Input: Large numeric display */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
              Spend Amount
            </label>
            <div className="relative flex items-center rounded-xl bg-slate-900 border border-slate-800 focus-within:border-emerald-500/50 transition-all overflow-hidden">
              <span className="pl-4 text-xl font-bold font-mono text-slate-500 select-none">
                RM
              </span>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full bg-transparent py-4 pl-2 pr-4 text-2xl font-bold font-mono text-slate-100 outline-none placeholder-slate-700"
              />
            </div>
          </div>

          {/* 2. Category Selector: Large Thumb-Friendly Row buttons */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
              Tap Spending Pool
            </label>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
              {/* Category: Food */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('food')}
                  id="quick-cat-food"
                  className={`w-full py-3.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all outline-none ${
                    category === 'food'
                      ? 'border-amber-500/80 bg-amber-500/10 text-amber-300 shadow-[0_0_12px_-3px_rgba(245,158,11,0.25)] scale-[1.02]'
                      : 'border-slate-850 bg-slate-900 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <Utensils className={`h-5 w-5 ${category === 'food' ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span className="text-[11px] font-bold">Food</span>
                  <span className="text-[9px] font-mono opacity-80 font-medium">RM{getBudgetPools(budgetConfig).food.weeklyTarget.toFixed(2)}/wk</span>
                </button>
                <button
                  type="button"
                  id="badge-quick-food-snack"
                  onClick={(e) => {
                    e.preventDefault();
                    handleQuickBadgeLog(10.00, 'food', 'Mamak/Snack');
                  }}
                  className="py-1 px-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[9px] text-amber-300 hover:bg-amber-500/20 transition-all font-mono font-bold text-center w-full truncate cursor-pointer active:scale-95"
                  title="Log RM10 (Mamak/Snack) instantly to Food"
                >
                  RM10 (Snack)
                </button>
              </div>

              {/* Category: Cigarettes */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('cigarettes')}
                  id="quick-cat-cigarettes"
                  className={`w-full py-3.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all outline-none ${
                    category === 'cigarettes'
                      ? 'border-emerald-500/80 bg-emerald-500/10 text-emerald-300 shadow-[0_0_12px_-3px_rgba(16,185,129,0.25)] scale-[1.02]'
                      : 'border-slate-850 bg-slate-900 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <Flame className={`h-5 w-5 ${category === 'cigarettes' ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span className="text-[11px] font-bold">Smokes</span>
                  <span className="text-[9px] font-mono opacity-80 font-medium">RM{getBudgetPools(budgetConfig).cigarettes.weeklyTarget.toFixed(2)}/wk</span>
                </button>
                <div className="h-[22px] select-none pointer-events-none" />
              </div>

              {/* Category: Fun */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('fun')}
                  id="quick-cat-fun"
                  className={`w-full py-3.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all outline-none ${
                    category === 'fun'
                      ? 'border-emerald-500/80 bg-emerald-500/10 text-emerald-300 shadow-[0_0_12px_-3px_rgba(16,185,129,0.25)] scale-[1.02]'
                      : 'border-slate-850 bg-slate-900 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <Sparkles className={`h-5 w-5 ${category === 'fun' ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span className="text-[11px] font-bold">Fun</span>
                  <span className="text-[9px] font-mono opacity-80 font-medium">RM{getBudgetPools(budgetConfig).fun.weeklyTarget.toFixed(2)}</span>
                </button>
                <div className="h-[22px] select-none pointer-events-none" />
              </div>

              {/* Category: Bills */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('bills')}
                  id="quick-cat-bills"
                  className={`w-full py-3.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all outline-none ${
                    category === 'bills'
                      ? 'border-violet-500/80 bg-violet-500/10 text-violet-300 shadow-[0_0_12px_-3px_rgba(139,92,246,0.25)] scale-[1.02]'
                      : 'border-slate-850 bg-slate-900 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <Receipt className={`h-5 w-5 ${category === 'bills' ? 'text-violet-400' : 'text-slate-500'}`} />
                  <span className="text-[11px] font-bold">Bills</span>
                  <span className="text-[9px] font-mono opacity-80 font-medium">RM{getBudgetPools(budgetConfig).bills.weeklyTarget.toFixed(2)}/wk</span>
                </button>
                <button
                  type="button"
                  id="badge-quick-bills-phone"
                  onClick={(e) => {
                    e.preventDefault();
                    handleQuickBadgeLog(110.00, 'bills', 'Automated Phone Bill Payment');
                  }}
                  className="py-1 px-1 rounded-lg bg-violet-500/10 border border-violet-500/20 text-[9px] text-violet-300 hover:bg-violet-500/20 transition-all font-mono font-bold text-center w-full truncate cursor-pointer active:scale-95"
                  title="Log RM110 (Phone) instantly to Bills"
                >
                  RM110 (Phone)
                </button>
              </div>

              {/* Category: Petrol */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('petrol')}
                  id="quick-cat-petrol"
                  className={`w-full py-3.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all outline-none ${
                    category === 'petrol'
                      ? 'border-cyan-500/80 bg-cyan-500/10 text-cyan-300 shadow-[0_0_12px_-3px_rgba(6,182,212,0.25)] scale-[1.02]'
                      : 'border-slate-850 bg-slate-900 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <Car className={`h-5 w-5 ${category === 'petrol' ? 'text-cyan-400' : 'text-slate-500'}`} />
                  <span className="text-[11px] font-bold">Petrol</span>
                  <span className="text-[9px] font-mono opacity-80 font-medium">RM{getBudgetPools(budgetConfig).petrol.weeklyTarget.toFixed(2)}/wk</span>
                </button>
                <button
                  type="button"
                  id="badge-quick-petrol-refill"
                  onClick={(e) => {
                    e.preventDefault();
                    handleQuickBadgeLog(30.00, 'petrol', 'Petrol Refuel');
                  }}
                  className="py-1 px-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-[9px] text-cyan-300 hover:bg-cyan-500/20 transition-all font-mono font-bold text-center w-full truncate cursor-pointer active:scale-95"
                  title="Log RM30 (Refill) instantly to Petrol"
                >
                  RM30 (Refuel)
                </button>
              </div>

              {/* Dynamic Custom Categories Option */}
              {customCategories.map((customCat) => {
                const isActive = category === customCat;
                const isLocked = lockedCategories.has(customCat);
                return (
                  <div key={customCat} className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        if (!isLocked) {
                          setCategory(customCat);
                        }
                      }}
                      id={`quick-cat-custom-${customCat}`}
                      className={`w-full py-3.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all outline-none truncate ${
                        isLocked
                          ? 'border-slate-800 bg-slate-950/60 text-slate-600 cursor-not-allowed opacity-55'
                          : isActive
                          ? 'border-pink-500/80 bg-pink-500/10 text-pink-300 shadow-[0_0_12px_-3px_rgba(219,39,119,0.25)] scale-[1.02]'
                          : 'border-slate-850 bg-slate-900 hover:border-slate-800 text-slate-400'
                      }`}
                      title={isLocked ? "This milestone savings goal is reached and locked for safety. Unlock on Dashboard to enable spending." : customCat}
                    >
                      <Tag className={`h-5 w-5 ${isLocked ? 'text-slate-605' : isActive ? 'text-pink-400' : 'text-slate-500'}`} />
                      <span className="text-[11px] font-bold truncate max-w-[80px] capitalize flex items-center gap-1">
                        {isLocked && <span>🔒</span>}
                        {customCat}
                      </span>
                      <span className="text-[9px] font-mono opacity-80 font-medium">
                        {isLocked ? 'Goal Locked' : 'Custom Pool'}
                      </span>
                    </button>
                    <div className="h-[22px] select-none pointer-events-none" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Obligation Lock Checkbox for Bills */}
          {category === 'bills' && (
            <div className="pt-0.5 pb-2">
              <label className="flex items-center gap-2.5 p-3 bg-violet-900/30 border border-violet-500/30 rounded-xl cursor-pointer hover:bg-violet-900/40 transition-colors group">
                <div className="relative flex items-center justify-center">
                  <input 
                    type="checkbox" 
                    checked={isPrimaryObligation} 
                    onChange={(e) => setIsPrimaryObligation(e.target.checked)} 
                    className="peer appearance-none w-5 h-5 border-2 border-violet-500/50 rounded-md checked:bg-violet-500 checked:border-violet-500 transition-all cursor-pointer bg-slate-900" 
                  />
                  <svg className="absolute w-3 h-3 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" viewBox="0 0 14 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M1 5L5 9L13 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] font-bold text-violet-200 group-hover:text-violet-100">Mark as Primary Monthly Obligation</span>
                  <span className="text-[9px] text-violet-400 font-medium">Bypass pacing; logs as 'Monthly Bills Paid'</span>
                </div>
              </label>
            </div>
          )}

          {category === 'petrol' && (
            <div className="pt-0.5 pb-2">
              <label className="flex items-center gap-2.5 p-3 bg-cyan-900/30 border border-cyan-500/30 rounded-xl cursor-pointer hover:bg-cyan-900/40 transition-colors group">
                <div className="relative flex items-center justify-center">
                  <input 
                    type="checkbox" 
                    checked={isReimbursable} 
                    onChange={(e) => setIsReimbursable(e.target.checked)} 
                    className="peer appearance-none w-5 h-5 border-2 border-cyan-500/50 rounded-md checked:bg-cyan-500 checked:border-cyan-500 transition-all cursor-pointer bg-slate-900" 
                  />
                  <svg className="absolute w-3 h-3 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" viewBox="0 0 14 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M1 5L5 9L13 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] font-bold text-cyan-200 group-hover:text-cyan-100">Company Reimbursable Trip</span>
                  <span className="text-[9px] text-cyan-400 font-medium">Bypass personal Petrol pool deduction and track in company claims</span>
                </div>
              </label>
            </div>
          )}

          {/* 3. Optional Memo text Input */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
              Memo / Notes <span className="text-slate-600 font-normal">(Optional)</span>
            </label>
            
            {/* Auto-Complete Badges */}
            {isNotesFocused && category && expenses && expenses
              .filter(e => e.category === category && e.notes && e.notes.trim())
              .reduce((acc, curr) => {
                const note = curr.notes.trim();
                acc[note] = (acc[note] || 0) + 1;
                return acc;
              }, {} as Record<string, number>)
              && Object.entries(expenses
              .filter(e => e.category === category && e.notes && e.notes.trim())
              .reduce((acc, curr) => {
                const note = curr.notes.trim();
                acc[note] = (acc[note] || 0) + 1;
                return acc;
              }, {} as Record<string, number>))
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-1.5 animate-in slide-in-from-top-2 fade-in duration-200">
                    {Object.entries(expenses
                      .filter(e => e.category === category && e.notes && e.notes.trim())
                      .reduce((acc, curr) => {
                        const note = curr.notes.trim();
                        acc[note] = (acc[note] || 0) + 1;
                        return acc;
                      }, {} as Record<string, number>))
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 3)
                        .map(([note]) => (
                          <button
                            key={note}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault(); // Prevents the input from losing focus
                              setNotes(note);
                            }}
                            className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full text-[9px] font-mono font-medium transition-colors border border-slate-700 hover:border-slate-600 truncate max-w-[150px]"
                          >
                            {note}
                          </button>
                    ))}
                  </div>
            )}

            <input
              type="text"
              placeholder="e.g. Starbucks, Mamak dinner..."
              value={notes}
              onFocus={() => setIsNotesFocused(true)}
              onBlur={() => setIsNotesFocused(false)}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-850 py-2.5 px-3.5 text-xs text-slate-100 outline-none placeholder-slate-700 focus:border-slate-700 transition-all"
            />
          </div>

          {/* Payment Method Sliding Toggle */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
              Payment Method
            </label>
            <div className="relative flex p-0.5 rounded-xl bg-slate-900 border border-slate-850 gap-0.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`relative z-10 w-1/2 py-2 text-center text-xs font-bold rounded-lg transition-all duration-200 outline-hidden cursor-pointer ${
                  paymentMethod === 'card'
                    ? 'bg-slate-800 text-emerald-400 border border-slate-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-400'
                }`}
              >
                Digital Card
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`relative z-10 w-1/2 py-2 text-center text-xs font-bold rounded-lg transition-all duration-200 outline-hidden cursor-pointer ${
                  paymentMethod === 'cash'
                    ? 'bg-slate-800 text-amber-400 border border-slate-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-400'
                }`}
              >
                Physical Cash
              </button>
            </div>
          </div>

          {/* Contextual Pacing Alert Guardrails */}
          {category === 'food' && weeklyFoodRemaining < 0.25 * baselineFoodAllocation && (
            <div
              id="pacing-alert-food"
              className="px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/25 rounded-xl text-[11px] text-amber-300 font-sans font-semibold flex items-center gap-2 animate-fade-in"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span>Pacing alert: Stick to local BU12 stalls/mamaks to preserve your baseline.</span>
            </div>
          )}

          {category === 'fun' && weeklyFunRemaining < 0.25 * baselineFunAllocation && (
            <div
              id="pacing-alert-fun"
              className="px-3.5 py-2.5 bg-blue-500/10 border border-blue-500/25 rounded-xl text-[11px] text-blue-300 font-sans font-semibold flex items-center gap-2 animate-fade-in"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse shrink-0" />
              <span>Pacing alert: Keep weekend activities low-cost to prevent a rollover deficit.</span>
            </div>
          )}

          {/* 4. Actions Grid: standard spend + manual sync log */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="sm:col-span-3 w-full rounded-xl bg-emerald-500 py-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 active:scale-98 transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/10"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-slate-950" />
                  <span>Saving to pool...</span>
                </>
              ) : (
                <span>Confirm & Log Spend</span>
              )}
            </button>

            {onOpenWithdrawal && (
              <button
                type="button"
                onClick={onOpenWithdrawal}
                id="open-withdrawal-transfer-btn"
                className="sm:col-span-2 w-full rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-705 hover:bg-slate-850 py-3.5 text-xs font-bold text-red-400 hover:text-red-300 active:scale-98 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Landmark className="h-3.5 w-3.5 text-red-500" />
                <span>Withdrawal</span>
              </button>
            )}
          </div>
        </form>

        {/* Feature 2: Variable Price Cigarette Quick-Counter Module */}
        <div className="border-t border-slate-900 pt-4.5 mt-4.5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-350 font-display flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-emerald-400" />
              Smokes Fast-Log Panel
            </h4>
            
            {/* Total boxes smoked this month badge */}
            <span className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[9px] font-mono font-bold text-emerald-400">
              {boxesSmokedThisMonth.toFixed(1)} Boxes Smoked This Month
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-end">
            {/* Quick button */}
            <button
              type="button"
              onClick={handleCigaretteQuickLog}
              disabled={isCigaretteSubmitting}
              className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-850 text-emerald-300 font-bold text-xs border border-emerald-500/20 hover:border-emerald-500/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-98"
            >
              {isCigaretteSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-350" />
              ) : (
                <Plus className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>+1 Box</span>
            </button>

            {/* Override Price Input */}
            <div className="space-y-1">
              <label className="text-[9px] font-sans font-bold uppercase text-slate-400 block">
                Override Price (RM)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="Default: 12.50"
                value={overridePrice}
                onChange={(e) => setOverridePrice(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-850 py-2.5 px-3 text-xs text-slate-100 placeholder-slate-700 outline-none focus:border-emerald-500/30 font-mono text-center"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Decorative prompt tips footer */}
      <div className="text-[10px] text-slate-400 flex items-start gap-1.5 bg-slate-50 border border-slate-100 p-2.5 rounded-xl">
        <Info className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
        <p className="leading-tight">
          <strong>Pro-tip:</strong> These limits auto-adjust inline depending on your weekly pace relative to targets. Red and amber highlights indicate urgent action required to preserve this month's pool!
        </p>
      </div>
    </div>
  );
}
