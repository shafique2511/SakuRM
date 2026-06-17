import React from 'react';
import { Expense, ExpenseCategory, getBudgetPools, getTotalMonthlyBudget, DEFAULT_BUDGET_CONFIG } from '../types';
import { Utensils, Flame, Sparkles, TrendingUp, Calendar, AlertTriangle, Receipt } from 'lucide-react';

interface BudgetOverviewProps {
  expenses: Expense[];
}

export default function BudgetOverview({ expenses }: BudgetOverviewProps) {
  // Get current date context (June 2026 in our metadata)
  const now = new Date(2026, 5, 11); // June is month index 5 (0-indexed) or let's use the actual local dates for resilience
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Helper: get start of current week (Let's say Monday)
  const getStartOfWeek = (d: Date) => {
    const date = new Date(d);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is Sunday
    return new Date(date.setDate(diff));
  };
  
  const startOfWeek = getStartOfWeek(now);
  startOfWeek.setHours(0, 0, 0, 0);

  // Helper: check if Firestore Timestamp or basic JS Date is in current month
  const isDocInCurrentMonth = (expenseDate: Date) => {
    return expenseDate.getFullYear() === currentYear && expenseDate.getMonth() === currentMonth;
  };

  // Helper: check if Expense is in current week
  const isDocInCurrentWeek = (expenseDate: Date) => {
    return expenseDate >= startOfWeek;
  };

  // Monthly totals calculation
  const monthlyExpenses = expenses.filter(e => {
    const expenseDate = e.createdAt ? e.createdAt.toDate() : new Date();
    return isDocInCurrentMonth(expenseDate);
  });

  const getMonthlySpentForCat = (cat: ExpenseCategory) => {
    return monthlyExpenses
      .filter(e => e.category === cat)
      .reduce((sum, e) => sum + e.amount, 0);
  };

  const getWeeklySpentForCat = (cat: ExpenseCategory) => {
    return expenses
      .filter(e => {
        const expenseDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.category === cat && isDocInCurrentWeek(expenseDate);
      })
      .reduce((sum, e) => sum + e.amount, 0);
  };

  // Overall totals
  const totalMonthlyBudget = getTotalMonthlyBudget(DEFAULT_BUDGET_CONFIG);
  const totalMonthlySpent = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
  const remainingMonthlyPool = totalMonthlyBudget - totalMonthlySpent;
  const overallUsagePercent = Math.min((totalMonthlySpent / totalMonthlyBudget) * 100, 100);

  // Category statistics array
  const pools = getBudgetPools(DEFAULT_BUDGET_CONFIG);
  const categoriesStats = (['food', 'cigarettes', 'fun', 'bills', 'petrol'] as ExpenseCategory[]).map(cat => {
    const pool = pools[cat];
    const mSpent = getMonthlySpentForCat(cat);
    const wSpent = getWeeklySpentForCat(cat);
    const mPercent = Math.min((mSpent / pool.monthlyLimit) * 100, 100);
    const wPercent = Math.min((wSpent / pool.weeklyTarget) * 100, 100);
    const remainingMonthly = pool.monthlyLimit - mSpent;
    const remainingWeekly = pool.weeklyTarget - wSpent;

    return {
      cat,
      pool,
      mSpent,
      wSpent,
      mPercent,
      wPercent,
      remainingMonthly,
      remainingWeekly,
    };
  });

  // Get icon component
  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'Utensils': return <Utensils className="h-4 w-4" />;
      case 'Flame': return <Flame className="h-4 w-4" />;
      case 'Sparkles': return <Sparkles className="h-4 w-4" />;
      case 'Receipt': return <Receipt className="h-4 w-4" />;
      default: return <TrendingUp className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Fluid Pool Main HUD Card */}
      <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-xl shadow-slate-900/10 transition-transform">
        <div className="relative z-10 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] uppercase tracking-wider font-semibold font-mono text-slate-300">
              Fluid Cash Pool
            </span>
            <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
              <Calendar className="h-3 w-3" /> June 2026
            </span>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wide font-medium text-slate-400">Monthly Remaining</p>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-display font-extrabold tracking-tight">
                RM{remainingMonthlyPool.toFixed(2)}
              </span>
              <span className="text-xs text-slate-400">/ RM{totalMonthlyBudget}</span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-500 ${
                  overallUsagePercent > 85 ? 'bg-red-500' : overallUsagePercent > 60 ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${overallUsagePercent}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>{overallUsagePercent.toFixed(1)}% Used</span>
              <span>RM{totalMonthlySpent.toFixed(2)} Spent</span>
            </div>
          </div>
        </div>

        {/* Decorative Grid Mesh */}
        <div className="absolute right-0 top-0 h-full w-1/2 opacity-10 bg-[linear-gradient(to_right,#808080_1px,transparent_1px),linear-gradient(to_bottom,#808080_1px,transparent_1px)] bg-[size:14px_24px] pointer-events-none" />
      </div>

      {/* Categories Breakdown */}
      <div className="space-y-3.5">
        <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400 font-display">
          Category Progress Pools
        </h2>

        {categoriesStats.map(({ cat, pool, mSpent, wSpent, mPercent, wPercent, remainingMonthly, remainingWeekly }) => {
          const isOverMonthly = mSpent > pool.monthlyLimit;
          const isOverWeekly = wSpent > pool.weeklyTarget;

          return (
            <div 
              key={cat} 
              id={`cat-card-${cat}`}
              className="rounded-2xl border border-slate-100 bg-white p-4 shadow-xs hover:border-slate-200 transition-all"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div 
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: pool.color }}
                  >
                    {getIcon(pool.icon)}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">{pool.label}</h3>
                    <p className="text-[10px] font-mono text-slate-400">Limit: RM{pool.monthlyLimit}/mo</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="block text-sm font-bold text-slate-900 font-mono">
                    RM{mSpent.toFixed(2)}
                  </span>
                  <span className={`text-[10px] font-medium ${isOverMonthly ? 'text-red-500 font-semibold' : 'text-slate-500'}`}>
                    {isOverMonthly ? 'Monthly Overdue' : `RM${remainingMonthly.toFixed(2)} left`}
                  </span>
                </div>
              </div>

              {/* Monthly progress indicator */}
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden mb-3">
                <div 
                  className="h-full rounded-full transition-all duration-500"
                  style={{ 
                    backgroundColor: pool.color,
                    width: `${mPercent}%` 
                  }}
                />
              </div>

              {/* Weekly Target Alert / Alert indicator */}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600 border border-slate-100/50">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <div>
                    <span className="font-medium text-slate-700">Weekly Target: </span>
                    <span className="font-mono text-slate-600">RM{wSpent.toFixed(2)} / RM{pool.weeklyTarget}</span>
                  </div>
                </div>
                {isOverWeekly ? (
                  <span className="flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 font-mono">
                    <AlertTriangle className="h-3 w-3" /> Limit exceeded
                  </span>
                ) : (
                  <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 font-mono">
                    RM{remainingWeekly.toFixed(2)} safe
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
