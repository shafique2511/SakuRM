import React, { useEffect, useState } from 'react';
import { Expense, ExpenseCategory, MonthlyBudget, BudgetConfig, getBudgetPools, getTotalMonthlyBudget } from '../types';
import { AlertCircle, CheckCircle, TrendingUp, DollarSign, Calendar, ArrowUpRight, Sparkles, Loader2, Landmark, X, Settings, Sliders, Plus } from 'lucide-react';
import { getTradingEquity, addTradingEquity, clearPendingClaims } from '../services/expenseService';

interface DashboardViewProps {
  expenses: Expense[];
  currentBudget?: MonthlyBudget;
  budgetConfig: BudgetConfig;
  onAddExpense?: (data: { amount: number; category: ExpenseCategory | 'income' | string; notes: string; createdAt: Date; type?: 'expense' | 'withdrawal' | 'income' | 'ad_hoc_income' | 'adjustment' | 'atm_withdrawal' | 'trading_reallocation'; paymentMethod?: 'card' | 'cash'; quantity?: number; status?: 'pending' | 'cleared'; executionDate?: Date; isPrimaryObligation?: boolean; hasChangeDeficit?: boolean; }) => Promise<void>;
  uid?: string;
  pendingClaims?: any[];
  onRefreshPendingClaims?: (userIdStr?: string) => Promise<void>;
  onUpdateBudget?: (updatedBudget: MonthlyBudget) => Promise<void> | void;
}

export default function DashboardView({
  expenses,
  currentBudget = {
    foodAlloc: 600,
    cigsAlloc: 200,
    funBaseAlloc: 590,
    billsAlloc: 200,
    petrolAlloc: 200,
    funSurplusRollover: 0
  },
  budgetConfig,
  onAddExpense,
  uid,
  pendingClaims = [],
  onRefreshPendingClaims,
  onUpdateBudget
}: DashboardViewProps) {
  const pendingClaimsTotal = pendingClaims?.reduce((sum, c) => sum + c.amount, 0) || 0;
  const [animate, setAnimate] = useState(false);
  const [startingDailyAllowance, setStartingDailyAllowance] = useState(0);
  const [activeDailyBalance, setActiveDailyBalance] = useState(0);
  const [remainingDays, setRemainingDays] = useState(1);
  const [totalFoodSpentThisMonth, setTotalFoodSpentThisMonth] = useState(0);
  const [tradingEquity, setTradingEquity] = useState<number>(0);
  const [isTradingAdminMenuOpen, setIsTradingAdminMenuOpen] = useState(false);

  // Manual trading capital pool transactions form states
  const [isTradingFormOpen, setIsTradingFormOpen] = useState(false);
  const [tradingAmount, setTradingAmount] = useState('');
  const [tradingType, setTradingType] = useState<'deposit' | 'withdraw'>('deposit');
  const [tradingNote, setTradingNote] = useState('');
  const [tradingSubmitting, setTradingSubmitting] = useState(false);
  const [tradingError, setTradingError] = useState<string | null>(null);
  const [tradingSuccess, setTradingSuccess] = useState<string | null>(null);

  // Market profit form states
  const [isProfitFormOpen, setIsProfitFormOpen] = useState(false);
  const [profitAmount, setProfitAmount] = useState('');
  const [profitDestination, setProfitDestination] = useState('trading_pool');
  const [profitSubmitting, setProfitSubmitting] = useState(false);
  const [profitError, setProfitError] = useState<string | null>(null);
  const [profitSuccess, setProfitSuccess] = useState<string | null>(null);

  // Custom categories unlocked statuses state
  const [unlockedGoals, setUnlockedGoals] = useState<string[]>([]);
  useEffect(() => {
    const cached = localStorage.getItem('saku_unlocked_goals');
    if (cached) {
      setUnlockedGoals(JSON.parse(cached));
    }
  }, []);

  const handleToggleUnlockGoal = (categoryName: string) => {
    let next: string[] = [];
    if (unlockedGoals.includes(categoryName)) {
      next = unlockedGoals.filter(g => g !== categoryName);
    } else {
      next = [...unlockedGoals, categoryName];
    }
    setUnlockedGoals(next);
    localStorage.setItem('saku_unlocked_goals', JSON.stringify(next));
    window.dispatchEvent(new Event('unlocked_goals_changed'));
  };

  const handleTradingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTradingError(null);
    setTradingSuccess(null);

    const amt = parseFloat(tradingAmount);
    if (isNaN(amt) || amt <= 0) {
      setTradingError('Please enter a valid amount greater than zero.');
      return;
    }

    if (tradingType === 'withdraw' && amt > tradingEquity) {
      setTradingError(`Insufficient funds. Your available trading capital is RM${tradingEquity.toFixed(2)}.`);
      return;
    }

    setTradingSubmitting(true);
    try {
      const finalAmount = tradingType === 'deposit' ? amt : -amt;
      const nextBalance = await addTradingEquity(uid || 'simulated-guest-uid', finalAmount);
      setTradingEquity(nextBalance);
      
      // Clear inputs upon success
      setTradingAmount('');
      setTradingNote('');
      setTradingSuccess(
        tradingType === 'deposit' 
          ? `Successfully deposited RM${amt.toFixed(2)} to your Trading Capital Ledger.` 
          : `Successfully withdrew RM${amt.toFixed(2)} from your Trading Capital Ledger.`
      );
      
      // Delay form closing to show success message
      setTimeout(() => {
        setTradingSuccess(null);
        setIsTradingFormOpen(false);
      }, 2500);
    } catch (err: any) {
      console.error('Error logging trading capital transaction:', err);
      setTradingError(err?.message || 'Failed to update trading ledger. Please try again.');
    } finally {
      setTradingSubmitting(false);
    }
  };

  // Internal Trading capital reallocation form states
  const [isReallocateFormOpen, setIsReallocateFormOpen] = useState(false);
  const [reallocateAmount, setReallocateAmount] = useState('');
  const [reallocateDestination, setReallocateDestination] = useState('food');
  const [reallocateNote, setReallocateNote] = useState('');
  const [reallocateSubmitting, setReallocateSubmitting] = useState(false);
  const [reallocateError, setReallocateError] = useState<string | null>(null);
  const [reallocateSuccess, setReallocateSuccess] = useState<string | null>(null);

  const handleReallocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReallocateError(null);
    setReallocateSuccess(null);

    const amt = parseFloat(reallocateAmount);
    if (isNaN(amt) || amt <= 0) {
      setReallocateError('Please enter a valid amount greater than zero.');
      return;
    }

    if (amt > tradingEquity) {
      setReallocateError(`Amount exceeds available Trading Capital of RM${tradingEquity.toFixed(2)}.`);
      return;
    }

    if (!reallocateDestination) {
      setReallocateError('Please select a destination category or custom vault.');
      return;
    }

    setReallocateSubmitting(true);
    try {
      // 1. Subtract the specified RM amount from running trading_pool_balance
      const nextBalance = await addTradingEquity(uid || 'simulated-guest-uid', -amt);
      
      // 2. Add exact RM amount back to selected category by logging a negative expense
      if (onAddExpense) {
        const destName = reallocateDestination;
        const formattedDest = destName.charAt(0).toUpperCase() + destName.slice(1);
        const autoNote = reallocateNote.trim() 
          ? `[Trading Reallocation] ${reallocateNote.trim()}`
          : `Reallocated RM${amt.toFixed(2)} from compounded Trading Capital back into ${formattedDest}.`;

        await onAddExpense({
          amount: -amt, // negative amount increases spending balance
          category: reallocateDestination,
          notes: autoNote,
          createdAt: new Date(),
          type: 'trading_reallocation',
          paymentMethod: 'card'
        });
      }

      setTradingEquity(nextBalance);
      setReallocateAmount('');
      setReallocateNote('');
      setReallocateSuccess(`Successfully reallocated RM${amt.toFixed(2)} to ${reallocateDestination}!`);
      
      setTimeout(() => {
        setReallocateSuccess(null);
        setIsReallocateFormOpen(false);
      }, 2500);
    } catch (err: any) {
      console.error('Error executing trading reallocation:', err);
      setReallocateError(err?.message || 'Failed to complete reallocation. Please try again.');
    } finally {
      setReallocateSubmitting(false);
    }
  };

  const handleProfitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfitError(null);
    setProfitSuccess(null);

    const amt = parseFloat(profitAmount);
    if (isNaN(amt) || amt <= 0) {
      setProfitError('Please enter a valid amount greater than zero.');
      return;
    }

    setProfitSubmitting(true);
    try {
      if (profitDestination === 'trading_pool') {
        const nextBalance = await addTradingEquity(uid || 'simulated-guest-uid', amt);
        setTradingEquity(nextBalance);
        
        if (onAddExpense) {
          await onAddExpense({
            amount: amt,
            category: 'trading_pool',
            notes: `[Trading Profit Compound] Logged RM${amt.toFixed(2)} market profit compounded directly.`,
            createdAt: new Date(),
            type: 'trading_reallocation',
            paymentMethod: 'card'
          });
        }
        setProfitSuccess(`Successfully compounded RM${amt.toFixed(2)} into Trading Pool!`);
      } else if (profitDestination === 'hard_savings') {
        if (onAddExpense) {
          await onAddExpense({
            amount: amt,
            category: 'hard_savings',
            notes: `[Trading Profit Injection] Sent RM${amt.toFixed(2)} market profits directly to Hard Savings.`,
            createdAt: new Date(),
            type: 'withdrawal',
            paymentMethod: 'card'
          });
        }
        setProfitSuccess(`Successfully sent RM${amt.toFixed(2)} to Hard Savings Vault!`);
      } else {
        if (onAddExpense) {
          const capitalized = profitDestination.toUpperCase();
          await onAddExpense({
            amount: -amt,
            category: profitDestination,
            notes: `[Trading Profit Injection] Injected RM${amt.toFixed(2)} market profit into ${capitalized} pool.`,
            createdAt: new Date(),
            type: 'trading_reallocation',
            paymentMethod: 'card'
          });
        }
        setProfitSuccess(`Successfully injected RM${amt.toFixed(2)} into ${profitDestination.toUpperCase()} category!`);
      }

      setProfitAmount('');
      setTimeout(() => {
        setProfitSuccess(null);
        setIsProfitFormOpen(false);
      }, 2500);
    } catch (err: any) {
      console.error('Error logging trading profit:', err);
      setProfitError(err?.message || 'Failed to log trading profit.');
    } finally {
      setProfitSubmitting(false);
    }
  };

  // Fetch investment / trading equity on uid or budget shift
  useEffect(() => {
    let active = true;
    const fetchTrading = async () => {
      try {
        const val = await getTradingEquity(uid || 'simulated-guest-uid');
        if (active) {
          setTradingEquity(val);
        }
      } catch (err) {
        console.error('Error loading trading equity:', err);
      }
    };
    fetchTrading();
    return () => {
      active = false;
    };
  }, [uid, currentBudget]);

  // Deposit Form State
  const [isDepositOpen, setIsDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(getTotalMonthlyBudget(budgetConfig).toFixed(2));
  const [depositPaymentMethod, setDepositPaymentMethod] = useState<'card' | 'cash'>('card');
  const [depositExecution, setDepositExecution] = useState<'immediate' | 'post_date'>('immediate');
  const [depositDate, setDepositDate] = useState<string>('');
  const [isDepositing, setIsDepositing] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositSuccess, setDepositSuccess] = useState(false);
  const [blueprintSummary, setBlueprintSummary] = useState<any | null>(null);
  const [isApplyingBlueprint, setIsApplyingBlueprint] = useState(false);

  // 19.7 (Revised): Flexible Budget Blueprint Preset state
  const [isPreviewingBlueprint, setIsPreviewingBlueprint] = useState(false);
  const [bpHardSavings, setBpHardSavings] = useState(600);
  const [bpTradingCapital, setBpTradingCapital] = useState(500);
  const [bpFamilyAllowance, setBpFamilyAllowance] = useState(400);
  const [bpFood, setBpFood] = useState(600);
  const [bpPetrol, setBpPetrol] = useState(200);
  const [bpCigs, setBpCigs] = useState(200);
  const [bpFun, setBpFun] = useState(300);
  const [bpBills, setBpBills] = useState(200);

  // Force Adjust Form State
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState('20.00');
  const [adjustNotes, setAdjustNotes] = useState('Forced balance reconciliation');
  const [adjustType, setAdjustType] = useState<'add' | 'subtract'>('subtract');
  const [adjustPaymentMethod, setAdjustPaymentMethod] = useState<'card' | 'cash'>('card');
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustSuccess, setAdjustSuccess] = useState(false);

  // Ad-Hoc Extra Income Modal State
  const [isExtraIncomeOpen, setIsExtraIncomeOpen] = useState(false);
  const [extraIncomeAmount, setExtraIncomeAmount] = useState('');
  const [extraIncomeNote, setExtraIncomeNote] = useState('');
  const [extraIncomeRouting, setExtraIncomeRouting] = useState<string>('surplus_pool');
  const [extraIncomePaymentMethod, setExtraIncomePaymentMethod] = useState<'card' | 'cash'>('card');
  const [newVaultName, setNewVaultName] = useState('');
  const [isExtraIncomeSubmitting, setIsExtraIncomeSubmitting] = useState(false);
  const [extraIncomeError, setExtraIncomeError] = useState<string | null>(null);
  const [extraIncomeSuccess, setExtraIncomeSuccess] = useState(false);

  // Trigger loading transitions on mount
  useEffect(() => {
    const timer = setTimeout(() => setAnimate(true), 100);
    return () => clearTimeout(timer);
  }, []);

  // Standardized around dynamic current local time
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Helper: get Monday 00:00:00 of any week
  const getStartOfWeek = (d: Date) => {
    const date = new Date(d);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1);
    const result = new Date(date.setDate(diff));
    result.setHours(0, 0, 0, 0);
    return result;
  };

  const parseVal = (valStr: string): number => {
    if (valStr === '') return 0;
    const num = parseFloat(valStr);
    return isNaN(num) ? 0 : num;
  };

  const handleOpenBlueprintPreview = () => {
    setBpHardSavings(600);
    setBpTradingCapital(500);
    setBpFamilyAllowance(400);
    setBpFood(600);
    setBpPetrol(200);
    setBpCigs(200);
    setBpFun(300);
    setBpBills(200);
    setDepositError(null);
    setIsPreviewingBlueprint(true);
  };

  const currentWeekStart = getStartOfWeek(now);

  // Calculate daily allowance and remaining days reactively
  useEffect(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const currentDate = today.getDate();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    const daysLeft = totalDaysInMonth - currentDate + 1; // inclusive of today
    setRemainingDays(daysLeft > 0 ? daysLeft : 1);

    // Calculate monthly spent
    const monthlySpent = expenses
      .filter((e) => {
        const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && expDate.getFullYear() === year && expDate.getMonth() === month;
      })
      .reduce((sum, e) => sum + e.amount, 0);

    const lockedFood = currentBudget.foodAlloc || budgetConfig.food_base;
    const lockedCigs = currentBudget.cigsAlloc || budgetConfig.cigs_base;
    const lockedFun = currentBudget.funBaseAlloc || budgetConfig.fun_base;
    const lockedBills = currentBudget.billsAlloc || budgetConfig.bills_base;

    const extraFood = Math.max(0, budgetConfig.food_base - lockedFood);
    const extraCigs = Math.max(0, budgetConfig.cigs_base - lockedCigs);
    const extraFun = Math.max(0, budgetConfig.fun_base - lockedFun);
    const extraBills = Math.max(0, budgetConfig.bills_base - lockedBills);

    const dynamicTotalMonthlyBudget = lockedFood + lockedCigs + lockedFun + lockedBills + (currentBudget.funSurplusRollover || 0) + extraFood + extraCigs + extraFun + extraBills;
    const remainingBudget = dynamicTotalMonthlyBudget - monthlySpent;

    // Feature 1: Dynamic Daily Allowance Gauge specifically for Food
    const startOfToday = new Date(today);
    startOfToday.setHours(0, 0, 0, 0);

    const foodSpentBeforeToday = expenses
      .filter((e) => {
        const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.category === 'food' && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && expDate.getFullYear() === year && expDate.getMonth() === month && expDate < startOfToday;
      })
      .reduce((sum, e) => sum + e.amount, 0);

    const foodSpentToday = expenses
      .filter((e) => {
        const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.category === 'food' && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && expDate.getFullYear() === year && expDate.getMonth() === month && expDate >= startOfToday;
      })
      .reduce((sum, e) => sum + e.amount, 0);

    setTotalFoodSpentThisMonth(foodSpentBeforeToday + foodSpentToday);
    
    // Starting Daily Allowance
    const remainingFoodAtStartOfDay = lockedFood + extraFood - foodSpentBeforeToday;
    const computedStartingAllowance = daysLeft > 0 ? Math.max(0, remainingFoodAtStartOfDay) / daysLeft : 0;
    setStartingDailyAllowance(computedStartingAllowance);
    
    // Active Balance
    setActiveDailyBalance(computedStartingAllowance - foodSpentToday);
  }, [expenses, currentBudget, budgetConfig]);

  // Overall Wallet balance matching all historical incomes minus all standard expenses & withdrawals split by Payment Method
  const isCash = (e: Expense) => e.paymentMethod === 'cash';
  const isCard = (e: Expense) => !e.paymentMethod || e.paymentMethod === 'card';

  // Digital Card Pool Calculations
  const isClearedIncome = (e: Expense) => (e.type === 'income' || e.type === 'ad_hoc_income') && (!e.status || e.status === 'cleared' || (e.status === 'pending' && e.executionDate && e.executionDate.toDate() <= new Date()));
  const totalIncomesCard = expenses.filter(e => isClearedIncome(e) && isCard(e)).reduce((sum, e) => sum + e.amount, 0);
  const totalExpensesCard = expenses.filter(e => e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && e.type !== 'adjustment' && isCard(e)).reduce((sum, e) => sum + e.amount, 0);
  const totalWithdrawalsCard = expenses.filter(e => e.type === 'withdrawal' && isCard(e)).reduce((sum, e) => sum + e.amount, 0);
  const totalAdjustmentsCard = expenses.filter(e => e.type === 'adjustment' && isCard(e)).reduce((sum, e) => sum + e.amount, 0);
  const digitalCardBalance = totalIncomesCard - totalExpensesCard - totalWithdrawalsCard + totalAdjustmentsCard - expenses.filter(e => e.type === 'atm_withdrawal').reduce((sum, e) => sum + e.amount, 0);

  // Physical Cash Pool Calculations
  const totalIncomesCash = expenses.filter(e => isClearedIncome(e) && isCash(e)).reduce((sum, e) => sum + e.amount, 0);
  const totalExpensesCash = expenses.filter(e => e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && e.type !== 'adjustment' && e.type !== 'atm_withdrawal' && isCash(e)).reduce((sum, e) => sum + e.amount, 0);
  const totalWithdrawalsCash = expenses.filter(e => e.type === 'withdrawal' && isCash(e)).reduce((sum, e) => sum + e.amount, 0);
  const totalAdjustmentsCash = expenses.filter(e => e.type === 'adjustment' && isCash(e)).reduce((sum, e) => sum + e.amount, 0);
  const physicalCashBalance = totalIncomesCash - totalExpensesCash - totalWithdrawalsCash + totalAdjustmentsCash + expenses.filter(e => e.type === 'atm_withdrawal').reduce((sum, e) => sum + e.amount, 0);

  // Combined Live Spending Account Balance / Available Wallet Balance
  const availableWalletBalance = digitalCardBalance + physicalCashBalance;

  // Calculate current month's adjustments for health system drift tracking
  const currentMonthAdjustments = expenses.filter((e) => {
    if (e.type !== 'adjustment') return false;
    const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
    return expDate.getFullYear() === currentYear && expDate.getMonth() === currentMonth;
  });

  const currentMonthLooseChange = expenses.filter((e) => {
    if (!e.hasChangeDeficit) return false;
    const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
    return expDate.getFullYear() === currentYear && expDate.getMonth() === currentMonth;
  }).reduce((sum, e) => sum + (Math.ceil(e.amount) - e.amount), 0);

  const rawDrift = currentMonthAdjustments.reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const monthlyDrift = Math.max(0, rawDrift - currentMonthLooseChange);

  // Lifetime sum of historical documents flagged as type: 'withdrawal'
  const totalHardSavingsWithdrawn = expenses
    .filter((e) => e.type === 'withdrawal')
    .reduce((sum, e) => sum + e.amount, 0);

  // Convert currentBudget to a locked config for past weeks to avoid retroactive inflation
  const lockedMonthConfig: BudgetConfig = {
    food_base: currentBudget.foodAlloc || budgetConfig.food_base,
    cigs_base: currentBudget.cigsAlloc || budgetConfig.cigs_base,
    fun_base: currentBudget.funBaseAlloc || budgetConfig.fun_base,
    bills_base: currentBudget.billsAlloc || budgetConfig.bills_base,
    petrol_base: currentBudget.petrolAlloc || budgetConfig.petrol_base,
  };
  const lockedPools = getBudgetPools(lockedMonthConfig);

  // Mid-Week Adjustment Rule: the proportional difference added to current week
  const midWeekDiff: Record<ExpenseCategory, number> = {
    food: Math.max(0, budgetConfig.food_base - lockedMonthConfig.food_base),
    cigarettes: Math.max(0, budgetConfig.cigs_base - lockedMonthConfig.cigs_base),
    fun: Math.max(0, budgetConfig.fun_base - lockedMonthConfig.fun_base),
    bills: Math.max(0, budgetConfig.bills_base - lockedMonthConfig.bills_base),
    petrol: Math.max(0, (budgetConfig.petrol_base ?? 200) - (lockedMonthConfig.petrol_base ?? 200)),
  };

  // Chained weekly rollover calculator
  let startMonday = getStartOfWeek(new Date());
  if (expenses.length > 0) {
    expenses.forEach(e => {
      const d = e.createdAt ? e.createdAt.toDate() : new Date();
      const mon = getStartOfWeek(d);
      if (mon < startMonday) {
        startMonday = mon;
      }
    });
  }

  // Iterate week by week
  let currentPointer = new Date(startMonday);
  let surplusRollover = 0; 

  interface ChainedWeek {
    start: Date;
    end: Date;
    baseBudget: number;
    surplusRolloverFromPrev: number;
    totalBudget: number;
    spent: number;
    surplusLeft: number;
  }

  const chainedWeeks: ChainedWeek[] = [];

  while (currentPointer <= currentWeekStart) {
    const weekStart = new Date(currentPointer);
    const weekEnd = new Date(currentPointer.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

    const weekTrans = expenses.filter(e => {
      const d = e.createdAt ? e.createdAt.toDate() : new Date();
      return d >= weekStart && d <= weekEnd;
    });

    const spent = weekTrans
      .filter(e => e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal')
      .reduce((sum, e) => sum + e.amount, 0);

    const baseBudget = lockedPools.food.weeklyTarget + lockedPools.cigarettes.weeklyTarget + lockedPools.fun.weeklyTarget + lockedPools.bills.weeklyTarget + lockedPools.petrol.weeklyTarget;
    const isCurrentWeek = weekStart.getTime() === currentWeekStart.getTime();
    const totalMidWeekDiff = isCurrentWeek ? (midWeekDiff.food + midWeekDiff.cigarettes + midWeekDiff.fun + midWeekDiff.bills + midWeekDiff.petrol) : 0;
    
    const totalBudget = baseBudget + surplusRollover + totalMidWeekDiff;
    const surplusLeft = totalBudget - spent; // Allow negative rollovers for discipline

    chainedWeeks.push({
      start: weekStart,
      end: weekEnd,
      baseBudget,
      surplusRolloverFromPrev: surplusRollover,
      totalBudget,
      spent,
      surplusLeft,
    });

    // Rollover unspent surplus to next week
    surplusRollover = surplusLeft;

    currentPointer = new Date(currentPointer.getTime() + 7 * 24 * 60 * 60 * 1000);
  }

  // Current active week statistics
  const currentWeekStats = chainedWeeks.find(w => w.start.getTime() === currentWeekStart.getTime()) || {
    baseBudget: lockedPools.food.weeklyTarget + lockedPools.cigarettes.weeklyTarget + lockedPools.fun.weeklyTarget + lockedPools.bills.weeklyTarget + lockedPools.petrol.weeklyTarget,
    surplusRolloverFromPrev: 0,
    totalBudget: lockedPools.food.weeklyTarget + lockedPools.cigarettes.weeklyTarget + lockedPools.fun.weeklyTarget + lockedPools.bills.weeklyTarget + lockedPools.petrol.weeklyTarget + (midWeekDiff.food + midWeekDiff.cigarettes + midWeekDiff.fun + midWeekDiff.bills + midWeekDiff.petrol),
    spent: 0,
    surplusLeft: lockedPools.food.weeklyTarget + lockedPools.cigarettes.weeklyTarget + lockedPools.fun.weeklyTarget + lockedPools.bills.weeklyTarget + lockedPools.petrol.weeklyTarget + (midWeekDiff.food + midWeekDiff.cigarettes + midWeekDiff.fun + midWeekDiff.bills + midWeekDiff.petrol),
  };

  const currentWeekSpent = expenses
    .filter(e => {
      const d = e.createdAt ? e.createdAt.toDate() : new Date();
      return e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && d >= currentWeekStart;
    })
    .reduce((sum, e) => sum + e.amount, 0);

  const currentWeekRemaining = currentWeekStats.totalBudget - currentWeekSpent;

  // Monthly active expenses
  const monthlyExpenses = expenses.filter((e) => {
    const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
    return e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && expDate.getFullYear() === currentYear && expDate.getMonth() === currentMonth;
  });

  const getCategoryLimit = (category: ExpenseCategory) => {
    if (category === 'food') return currentBudget.foodAlloc || 600;
    if (category === 'cigarettes') return currentBudget.cigsAlloc || 200;
    if (category === 'bills') return currentBudget.billsAlloc || 200;
    if (category === 'petrol') return currentBudget.petrolAlloc || budgetConfig.petrol_base || 200;
    return (currentBudget.funBaseAlloc || 590) + (currentBudget.funSurplusRollover || 0);
  };

  // Chain weekly rollover per category up to the current week
  const categoryPoolsChain: Record<ExpenseCategory, number> = {
    food: 0,
    cigarettes: 0,
    fun: 0,
    bills: 0,
    petrol: 0
  };

  let ptr = new Date(startMonday);
  while (ptr < currentWeekStart) {
    const wStart = new Date(ptr);
    const wEnd = new Date(ptr.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

    const categories = ['food', 'cigarettes', 'fun', 'bills', 'petrol'] as ExpenseCategory[];
    categories.forEach(cat => {
      const weeklySpent = expenses
        .filter(e => {
          const d = e.createdAt ? e.createdAt.toDate() : new Date();
          return e.category === cat && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && d >= wStart && d <= wEnd;
        })
        .reduce((sum, e) => sum + e.amount, 0);

      const baseWeekly = lockedPools[cat].weeklyTarget;
      const prevRollover = categoryPoolsChain[cat];
      const totalWeeklyLimit = baseWeekly + prevRollover;
      const surplusLeft = totalWeeklyLimit - weeklySpent; // Allow negative rollovers for discipline
      
      // Rollover unspent surplus to next week
      categoryPoolsChain[cat] = surplusLeft;
    });

    ptr = new Date(ptr.getTime() + 7 * 24 * 60 * 60 * 1000);
  }

  // Calculate stats for each Category
  const categoriesList = (['food', 'cigarettes', 'fun', 'bills', 'petrol'] as ExpenseCategory[]).map((cat) => {
    const pool = lockedPools[cat];
    const catLimit = getCategoryLimit(cat); // This uses currentBudget which doesn't include midWeekDiff yet, let's fix below!
    const effectiveCatLimit = catLimit + midWeekDiff[cat];
    
    // Monthly spent
    const monthlySpent = monthlyExpenses
      .filter((e) => e.category === cat)
      .reduce((sum, e) => sum + e.amount, 0);

    // Weekly spent (pure current week spending from Monday to Sunday)
    const weeklySpent = expenses
      .filter((e) => {
        const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.category === cat && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && expDate >= currentWeekStart;
      })
      .reduce((sum, e) => sum + e.amount, 0);

    const weeklyTarget = pool.weeklyTarget;
    const rolloverCarriedForward = categoryPoolsChain[cat] || 0;
    
    // Formula for Metric B True Available Balance:
    const availablePool = effectiveCatLimit + rolloverCarriedForward - monthlySpent;

    const currentWeeklyLimit = weeklyTarget + rolloverCarriedForward + midWeekDiff[cat];
    // Formula for Metric A Pure Weekly Pace against dynamically adjusted weekly baseline:
    const weeklyPacingPercentage = currentWeeklyLimit > 0 ? Math.min((weeklySpent / currentWeeklyLimit) * 100, 100) : 100;
    const weeklyRemaining = currentWeeklyLimit - weeklySpent;

    const hasObligationLockedThisWeek = cat === 'bills' && expenses.some(e => {
        const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.category === 'bills' && e.isPrimaryObligation === true && expDate >= currentWeekStart;
    });

    return {
      cat,
      pool,
      catLimit: effectiveCatLimit,
      weeklyTarget: currentWeeklyLimit,
      monthlySpent,
      weeklySpent,
      weeklyRemaining,
      rolloverCarriedForward,
      availablePool,
      weeklyPacingPercentage,
      isOverWeekly: weeklySpent > currentWeeklyLimit,
      hasObligationLockedThisWeek,
    };
  });

  // Dynamic Custom Categories Calculations
  const customCategoriesSet = new Set<string>();
  if (currentBudget?.customCategoryName && currentBudget.customCategoryName.trim() !== '') {
    customCategoriesSet.add(currentBudget.customCategoryName.trim());
  }
  if (currentBudget?.customCategoryAllocs) {
    Object.keys(currentBudget.customCategoryAllocs).forEach(k => {
      if (k.trim() !== '') customCategoriesSet.add(k.trim());
    });
  }
  expenses.forEach((e) => {
    if (
      e.category &&
      e.category !== 'income' &&
      e.category !== 'withdrawal' &&
      e.category !== 'adjustment' &&
      !['food', 'cigarettes', 'fun', 'bills', 'petrol'].includes(e.category)
    ) {
      customCategoriesSet.add(e.category);
    }
  });
  const customCategories = Array.from(customCategoriesSet);

  const customCategoriesList = customCategories.map((customCat) => {
    let initialAlloc = currentBudget?.customCategoryAllocs?.[customCat] || 0;
    if (customCat === currentBudget?.customCategoryName && !currentBudget?.customCategoryAllocs?.[customCat]) {
      initialAlloc += (currentBudget.customCategoryAlloc || 0);
    }
    
    // total historical spent (all time!)
    const totalSpentInHistory = expenses
      .filter((e) => e.category === customCat && e.type !== 'income' && e.type !== 'ad_hoc_income' && e.type !== 'withdrawal' && e.type !== 'adjustment')
      .reduce((sum, e) => sum + e.amount, 0);

    const balanceLeft = initialAlloc - totalSpentInHistory;

    // monthly/weekly stats for the UI
    const monthlySpent = monthlyExpenses
      .filter((e) => e.category === customCat)
      .reduce((sum, e) => sum + e.amount, 0);

    const weeklySpent = monthlyExpenses
      .filter((e) => {
        const expDate = e.createdAt ? e.createdAt.toDate() : new Date();
        return e.category === customCat && expDate >= currentWeekStart;
      })
      .reduce((sum, e) => sum + e.amount, 0);

    const spentBeforeThisWeekTotal = totalSpentInHistory - weeklySpent;

    const poolAtStartOfWeek = initialAlloc - spentBeforeThisWeekTotal;
    const targetGoal = currentBudget?.customCategoryTargets?.[customCat] || 0;
    
    let velocityPercent = 0;
    let progressWidth = 0;
    let isSavingsGoal = targetGoal > 0;
    
    if (isSavingsGoal) {
      velocityPercent = (balanceLeft / targetGoal) * 100;
      progressWidth = Math.min(Math.max(0, velocityPercent), 100);
    } else {
      velocityPercent = poolAtStartOfWeek > 0 ? (weeklySpent / poolAtStartOfWeek) * 100 : (weeklySpent > 0 ? 100 : 0);
      progressWidth = Math.min(Math.max(0, velocityPercent), 100);
    }

    return {
      categoryName: customCat,
      initialAlloc,
      totalSpentInHistory,
      monthlySpent,
      weeklySpent,
      spentBeforeThisWeekTotal,
      poolAtStartOfWeek,
      balanceLeft,
      velocityPercent,
      progressWidth,
      targetGoal,
      isSavingsGoal
    };
  }).filter((c) => c.balanceLeft > 0); // Hide if RM0 or below

  // Global pool totals
  const totalMonthlySpent = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
  const dynamicTotalMonthlyBudget = (currentBudget.foodAlloc || 600) + (currentBudget.cigsAlloc || 200) + (currentBudget.funBaseAlloc || 590) + (currentBudget.billsAlloc || 200) + (currentBudget.petrolAlloc || 200) + (currentBudget.funSurplusRollover || 0) + midWeekDiff.food + midWeekDiff.cigarettes + midWeekDiff.fun + midWeekDiff.bills + midWeekDiff.petrol;
  const overallRemaining = dynamicTotalMonthlyBudget - totalMonthlySpent;
  const overallPercentage = Math.min((totalMonthlySpent / dynamicTotalMonthlyBudget) * 100, 105);

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    setDepositSuccess(false);

    const val = parseFloat(depositAmount);
    if (isNaN(val) || val <= 0) {
      setDepositError('Please enter a valid deposit amount.');
      return;
    }

    if (!onAddExpense) {
      setDepositError('Database integration hook missing.');
      return;
    }

    setIsDepositing(true);
    try {
      const dateToExecute = depositExecution === 'post_date' && depositDate ? new Date(depositDate) : new Date();
      await onAddExpense({
        amount: val,
        category: 'income',
        notes: `Manual Salary / Income Deposit (${depositPaymentMethod === 'cash' ? 'Cash' : 'Card'})`,
        createdAt: new Date(),
        type: 'income',
        paymentMethod: depositPaymentMethod,
        status: depositExecution === 'post_date' ? 'pending' : 'cleared',
        executionDate: depositExecution === 'post_date' ? dateToExecute : undefined
      });

      setDepositSuccess(true);
      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]);
      }

      setTimeout(() => {
        setDepositSuccess(false);
        setIsDepositOpen(false);
        setDepositAmount(getTotalMonthlyBudget(budgetConfig).toFixed(2));
      }, 1500);
    } catch (err: any) {
      setDepositError(err?.message || 'Failed to complete deposit.');
    } finally {
      setIsDepositing(false);
    }
  };

  const handleExtraIncomeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtraIncomeError(null);
    setExtraIncomeSuccess(false);

    const val = parseFloat(extraIncomeAmount);
    if (isNaN(val) || val <= 0) {
      setExtraIncomeError('Please enter a valid amount greater than zero.');
      return;
    }

    if (!onAddExpense) {
      setExtraIncomeError('Database integration hook missing.');
      return;
    }

    const noteText = extraIncomeNote.trim() || 'Extra Income Inflow';

    setIsExtraIncomeSubmitting(true);
    try {
      let finalCategoryRef = 'surplus_pool';
      
      // Determine destination & perform container update
      if (extraIncomeRouting === 'surplus_pool') {
        const updated = {
          ...currentBudget,
          surplusAmount: (currentBudget.surplusAmount || 0) + val,
          hasRoutedSurplus: false
        };
        if (onUpdateBudget) {
          await onUpdateBudget(updated);
        }
        finalCategoryRef = 'surplus_pool';
      } else if (extraIncomeRouting === 'trading_pool') {
        const nextBalance = await addTradingEquity(uid || 'simulated-guest-uid', val);
        setTradingEquity(nextBalance);
        finalCategoryRef = 'trading_pool';
      } else if (extraIncomeRouting.startsWith('category:')) {
        const catName = extraIncomeRouting.split(':')[1];
        const keyMap: Record<string, keyof MonthlyBudget> = {
          food: 'foodAlloc',
          cigarettes: 'cigsAlloc',
          fun: 'funBaseAlloc',
          bills: 'billsAlloc',
          petrol: 'petrolAlloc'
        };
        const budgetKey = keyMap[catName];
        if (budgetKey) {
          const updated = {
            ...currentBudget,
            [budgetKey]: (Number(currentBudget[budgetKey]) || 0) + val
          };
          if (onUpdateBudget) {
            await onUpdateBudget(updated);
          }
        }
        finalCategoryRef = catName;
      } else if (extraIncomeRouting.startsWith('custom_vault:') || extraIncomeRouting === 'new_vault') {
        let vaultName = '';
        if (extraIncomeRouting === 'new_vault') {
          vaultName = newVaultName.trim();
          if (!vaultName) {
            setExtraIncomeError('Please provide a name for the new Savings Vault.');
            setIsExtraIncomeSubmitting(false);
            return;
          }
        } else {
          vaultName = extraIncomeRouting.split(':')[1];
        }

        const nextAllocs = { ...(currentBudget.customCategoryAllocs || {}) };
        nextAllocs[vaultName] = (Number(nextAllocs[vaultName]) || 0) + val;
        
        const updated = {
          ...currentBudget,
          customCategoryAllocs: nextAllocs
        };
        if (onUpdateBudget) {
          await onUpdateBudget(updated);
        }
        finalCategoryRef = vaultName;
      }

      // Write event to main transaction ledger with type: 'ad_hoc_income'
      await onAddExpense({
        amount: val,
        category: finalCategoryRef,
        notes: noteText,
        createdAt: new Date(),
        type: 'ad_hoc_income',
        paymentMethod: extraIncomePaymentMethod,
        status: 'cleared'
      });

      setExtraIncomeSuccess(true);
      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]);
      }
      setTimeout(() => {
        setIsExtraIncomeOpen(false);
        setExtraIncomeAmount('');
        setExtraIncomeNote('');
        setNewVaultName('');
        setExtraIncomeSuccess(false);
      }, 1500);
    } catch (err: any) {
      console.error('Error adding extra income:', err);
      setExtraIncomeError(err?.message || 'Failed to submit extra income.');
    } finally {
      setIsExtraIncomeSubmitting(false);
    }
  };

  const handleExecuteBlueprint = async () => {
    const totalAllocated = bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills;
    if (Math.abs(3000 - totalAllocated) > 0.01) {
      setDepositError(`Allocation discrepancy. Expected exactly RM3,000.00, but got RM${totalAllocated.toFixed(2)}.`);
      return;
    }

    setDepositError(null);
    setIsApplyingBlueprint(true);
    try {
      if (!onAddExpense) {
        throw new Error('Database integration hook missing.');
      }

      const today = new Date();

      // 1. Add salary nett income of RM3,000
      await onAddExpense({
        amount: 3000,
        category: 'income',
        notes: 'Salary Nett Inflow Deposit (Approved RM3,000 Custom Blueprint)',
        createdAt: today,
        type: 'income',
        paymentMethod: 'card',
        status: 'cleared',
      });

      // 2. Add external hard savings tracker record (if > 0)
      if (bpHardSavings > 0) {
        await onAddExpense({
          amount: bpHardSavings,
          category: 'hard_savings',
          notes: `Approved Custom Blueprint allocation package to External Hard Savings`,
          createdAt: today,
          type: 'withdrawal',
          paymentMethod: 'card',
        });
      }

      // 3. Add to trading pool transaction (if > 0)
      if (bpTradingCapital > 0) {
        await onAddExpense({
          amount: bpTradingCapital,
          category: 'trading_pool',
          notes: `Approved Custom Blueprint allocation package compounded to Trading Pool`,
          createdAt: today,
          type: 'trading_reallocation',
          paymentMethod: 'card',
        });

        // Update running trading pool balance
        const nextBalance = await addTradingEquity(uid || 'simulated-guest-uid', bpTradingCapital);
        setTradingEquity(nextBalance);
      }

      // 4. Add custom fixed record for family allowance (if > 0)
      if (bpFamilyAllowance > 0) {
        await onAddExpense({
          amount: bpFamilyAllowance,
          category: "Mother's Allowance",
          notes: "Approved Custom Blueprint immediate outbound obligation to mother",
          createdAt: today,
          type: 'expense',
          paymentMethod: 'card',
        });
      }

      // 5. Update Core 5 Category monthly budget allocations
      const updatedBudget: MonthlyBudget = {
        ...currentBudget,
        foodAlloc: bpFood,
        petrolAlloc: bpPetrol,
        cigsAlloc: bpCigs,
        funBaseAlloc: bpFun,
        billsAlloc: bpBills,
      };

      if (onUpdateBudget) {
        await onUpdateBudget(updatedBudget);
      }

      setBlueprintSummary({
        totalInflow: 3000,
        hardSavings: bpHardSavings,
        tradingPool: bpTradingCapital,
        mothersAllowance: bpFamilyAllowance,
        food: bpFood,
        petrol: bpPetrol,
        cigs: bpCigs,
        fun: bpFun,
        bills: bpBills,
        remainingUndistributed: 0,
      });

      if ('vibrate' in navigator) {
        navigator.vibrate([50, 40, 50]);
      }
      setIsPreviewingBlueprint(false);
    } catch (err: any) {
      setDepositError(err?.message || 'Failed to apply custom move blueprint.');
    } finally {
      setIsApplyingBlueprint(false);
    }
  };

  let driftDotColor = 'bg-emerald-500';
  let driftDotMessage = 'Perfect tracking execution. Monthly drift is exactly RM0.00.';
  if (monthlyDrift > 50) {
    driftDotColor = 'bg-rose-500';
    driftDotMessage = 'Significant logging blindspots; needs discipline. Drift exceeds RM50.00.';
  } else if (monthlyDrift > 0) {
    driftDotColor = 'bg-amber-400';
    driftDotMessage = 'Minor tracking leaks. Monthly drift is between RM0.01 and RM50.00.';
  }

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError(null);
    setAdjustSuccess(false);

    const amountValue = parseFloat(adjustAmount);
    if (isNaN(amountValue) || amountValue <= 0) {
      setAdjustError('Please specify a positive valid amount.');
      return;
    }

    if (!onAddExpense) {
      setAdjustError('Database integration hook missing.');
      return;
    }

    setIsAdjusting(true);
    try {
      const signedAmount = adjustType === 'add' ? amountValue : -amountValue;

      await onAddExpense({
        amount: signedAmount,
        category: 'adjustment',
        notes: `${adjustNotes || 'Forced balance reconciliation'} (${adjustPaymentMethod === 'cash' ? 'Cash' : 'Card'})`,
        createdAt: new Date(),
        type: 'adjustment',
        paymentMethod: adjustPaymentMethod,
      });

      setAdjustSuccess(true);
      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]);
      }

      setTimeout(() => {
        setAdjustSuccess(false);
        setIsAdjustOpen(false);
        setAdjustAmount('20.00');
        setAdjustNotes('Forced balance reconciliation');
      }, 1500);
    } catch (err: any) {
      setAdjustError(err?.message || 'Failed to complete adjustment.');
    } finally {
      setIsAdjusting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Wallet Balance Hero Panel with Deposit Income & Force Adjust Buttons */}
      <div 
        id="wallet-balance-hero"
        className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--tw-gradient-stops))] from-emerald-500/15 via-slate-950 to-slate-950 pointer-events-none" />
        
        <div className="relative z-10 space-y-1 flex-1">
          <div className="flex items-center gap-2 text-[10px] uppercase font-mono font-bold tracking-widest text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse animate-duration-1000" />
            <span>Available Wallet Balance</span>
            
            {/* Health Indicator Dot next to Master Account Balance Label */}
            <div className="flex items-center gap-1.5 ml-2 shrink-0 relative group cursor-help bg-slate-900 border border-slate-800/80 px-2 py-0.5 rounded-full select-none">
              <span className={`h-2 w-2 rounded-full ${driftDotColor} shadow-sm animate-pulse shadow-indigo-500/50`} />
              <span className="text-[8px] font-bold text-slate-400 font-mono tracking-normal leading-none capitalize">
                Drift: RM {monthlyDrift.toFixed(2)}
              </span>

              {/* Hover Tooltip explaining system health drift */}
              <div className="absolute left-1/2 -translate-x-1/2 bottom-5 mb-1.5 hidden group-hover:block transition-all z-50 bg-slate-900 border border-slate-800 text-white rounded-xl p-3 w-52 shadow-2xl text-[10px] tracking-normal leading-relaxed font-sans cursor-default normal-case">
                <div className="flex items-center gap-1.5 mb-1.5 pb-1 border-b border-slate-800">
                  <span className={`h-2.5 w-2.5 rounded-full ${driftDotColor} inline-block`} />
                  <span className="font-extrabold text-[10px] text-slate-100 tracking-tight">System Health Status</span>
                </div>
                <p className="text-slate-300 font-normal">
                  {driftDotMessage}
                </p>
                <p className="text-[8px] text-slate-500 font-mono mt-1 pt-1 border-t border-slate-850">
                  Resets automatically on the 1st of next month.
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <span className={`text-3xl font-display font-black tracking-tight ${availableWalletBalance < 0 ? 'text-red-500' : 'text-white'}`}>
              RM {availableWalletBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          
          {/* Distinct sub-balances */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5 pb-1 max-w-lg">
            <div id="sub-balance-card" className="flex items-center gap-1.5 text-[11px] font-mono font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-xs shadow-emerald-400/50" />
              <span className="text-slate-400">Digital Card:</span>
              <span className={`font-extrabold ${digitalCardBalance < 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
                RM {digitalCardBalance.toFixed(2)}
              </span>
            </div>
            <div id="sub-balance-cash" className="flex items-center gap-1.5 text-[11px] font-mono font-medium sm:border-l sm:border-slate-850 sm:pl-4">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-xs shadow-amber-400/50" />
              <span className="text-slate-400">Physical Cash:</span>
              <span className={`font-extrabold ${physicalCashBalance < 0 ? 'text-rose-400' : 'text-amber-300'}`}>
                RM {physicalCashBalance.toFixed(2)}
              </span>
            </div>
          </div>

          <p className="text-[9px] text-slate-400">
            Current cash reserves based on manual deposits minus overall spending & adjustments
          </p>
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <button
            onClick={() => setIsDepositOpen(true)}
            id="deposit-salary-income-btn"
            className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-350 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-97 cursor-pointer"
          >
            <DollarSign className="h-3.5 w-3.5 shrink-0" />
            <span>Deposit Salary</span>
          </button>
          <button
            onClick={() => {
              setExtraIncomeAmount('');
              setExtraIncomeNote('');
              setExtraIncomeRouting('surplus_pool');
              setExtraIncomePaymentMethod('card');
              setExtraIncomeError(null);
              setExtraIncomeSuccess(false);
              setIsExtraIncomeOpen(true);
            }}
            id="add-extra-income-btn"
            className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-97 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 shrink-0 text-indigo-200" />
            <span>+ Add Extra Income</span>
          </button>
          <button
            onClick={() => setIsAdjustOpen(true)}
            id="force-adjust-balance-btn"
            className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-850 hover:border-slate-700 text-slate-300 font-black text-xs flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-97 cursor-pointer font-mono"
            title="Calibrate actual currency vs digital ledger"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>Force Adjust</span>
          </button>
        </div>
      </div>

      {pendingClaimsTotal > 0 && (
        <div id="pending-company-claims-badge-header" className="flex items-center gap-2.5 px-4.5 py-3 bg-amber-50 border border-amber-200 rounded-2xl shadow-3xs animate-fade-in text-xs w-full justify-between">
          <div className="flex items-center gap-2 text-amber-800 font-bold font-sans">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            <span>Pending Company claims waiting for settlement: <strong className="font-mono text-sm ml-1">RM {pendingClaimsTotal.toFixed(2)}</strong></span>
          </div>
          <span className="text-[10px] font-mono text-amber-600 bg-amber-100/50 border border-amber-200/50 px-2 py-0.5 rounded-full uppercase font-bold tracking-wider">Unsettled</span>
        </div>
      )}

      {/* 2. Active Weekly Rollover Target Pool Info */}
      <div 
        id="active-weekly-rollover-panel"
        className="rounded-2xl border border-zinc-850/80 bg-zinc-900/50 backdrop-blur-md p-5 shadow-sm"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] uppercase font-mono font-bold tracking-wider text-zinc-500">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              Active Weekly Pool
            </div>
            <div className="mt-1 flex items-baseline gap-1 flex-wrap">
              <span className={`text-2xl font-display font-black tracking-tight ${currentWeekRemaining < 0 ? 'text-rose-400' : 'text-zinc-100'}`}>
                RM {currentWeekRemaining.toFixed(2)}
              </span>
              <span className="text-xs text-zinc-400 font-mono">remaining of RM {currentWeekStats.totalBudget.toFixed(2)} limit</span>
            </div>
            {currentWeekStats.surplusRolloverFromPrev > 0 && (
              <div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                <Sparkles className="h-3 w-3 text-emerald-400 shrink-0" />
                <span>Includes RM {currentWeekStats.surplusRolloverFromPrev.toFixed(2)} unspent rolled-over surplus from last week!</span>
              </div>
            )}
          </div>
          
          <div className="text-[10px] text-zinc-400 bg-zinc-950/70 border border-zinc-800/60 p-3 rounded-xl max-w-sm leading-relaxed shrink-0">
            <strong>Weekly Mechanics:</strong> RM{currentWeekStats.baseBudget.toFixed(2)} is allocated each Monday. Rollover surplus is calculated at Sunday 23:59:59 PM and added as top-up spending pool.
          </div>
        </div>
      </div>

      {/* 3. Original Food Daily Gauge Alert Indicator */}
      <div 
        id="daily-allowance-metric"
        className="rounded-2xl border border-zinc-850/80 bg-gradient-to-br from-amber-500/5 via-zinc-900/50 to-zinc-900/50 p-5 shadow-sm hover:shadow-md transition-all duration-300"
      >
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-widest font-bold text-amber-400 font-mono flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            Food Balance Daily Gauge
          </p>
          <span className="text-[9px] font-mono font-bold text-zinc-400 bg-zinc-950/60 border border-zinc-800/80 px-2.5 py-0.5 rounded-md">
            {remainingDays} days remaining
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-4">
          <div>
            <span className="text-[10px] font-semibold text-zinc-400 block uppercase tracking-wider font-mono">Starting Allowance</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <h2 className="text-xl font-display font-medium tracking-tight text-zinc-100">
                RM {startingDailyAllowance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h2>
            </div>
          </div>
          <div>
            <span className="text-[10px] font-semibold text-zinc-400 block uppercase tracking-wider font-mono">Active Balance</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <h2 className={`text-2xl font-display font-extrabold tracking-tight ${activeDailyBalance < 0 ? 'text-rose-400 font-bold' : 'text-zinc-100'}`}>
                RM {activeDailyBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h2>
            </div>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-zinc-800/60 text-[10px] text-zinc-400 font-medium flex items-center justify-between">
          <span>
            Remaining Food Pool:{' '}
            <strong className={`font-mono ${((currentBudget.foodAlloc || budgetConfig.food_base) + Math.max(0, budgetConfig.food_base - (currentBudget.foodAlloc || budgetConfig.food_base)) - totalFoodSpentThisMonth) < 0 ? 'text-rose-400' : 'text-zinc-300'}`}>
              RM {((currentBudget.foodAlloc || budgetConfig.food_base) + Math.max(0, budgetConfig.food_base - (currentBudget.foodAlloc || budgetConfig.food_base)) - totalFoodSpentThisMonth).toFixed(2)}
            </strong>
          </span>
          <span className="text-zinc-500 font-semibold font-mono">Calculated Live</span>
        </div>
      </div>

      {/* 4. Original Month progress card & surplus card */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-zinc-850/80 bg-zinc-900/50 p-4 shadow-sm hover:shadow-md transition-all duration-300">
          <p className="text-[10px] uppercase tracking-wider font-bold text-zinc-500 font-mono">
            Month Aggregate Spent
          </p>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-display font-extrabold text-zinc-150">
              RM{totalMonthlySpent.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-zinc-400">
            <TrendingUp className="h-3.5 w-3.5 text-zinc-500" />
            <span>Of RM{dynamicTotalMonthlyBudget} total pool</span>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-850/80 bg-zinc-900/50 p-4 shadow-sm hover:shadow-md transition-all duration-300">
          <p className="text-[10px] uppercase tracking-wider font-bold text-zinc-500 font-mono">
            Dynamic Safety Buffer
          </p>
          <div className="flex items-baseline gap-1 mt-1">
            <span className={`text-xl font-display font-extrabold ${overallRemaining < 0 ? 'text-rose-400 font-bold' : 'text-emerald-450 font-bold'}`}>
              RM{overallRemaining.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-zinc-400">
            <span className={`h-1.5 w-1.5 rounded-full ${overallRemaining < 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
            <span>{Math.max(0, (overallRemaining / dynamicTotalMonthlyBudget) * 100).toFixed(0)}% funds left</span>
          </div>
        </div>
      </div>

      {/* 5. Executive category pools progress list */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 font-display">
            Category Breakdown Metrics
          </h3>
          <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
            <Calendar className="h-3 w-3" /> Auto Sync
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {categoriesList.map(({ cat, pool, catLimit, weeklyTarget, monthlySpent, weeklySpent, weeklyRemaining, rolloverCarriedForward, availablePool, weeklyPacingPercentage, isOverWeekly, hasObligationLockedThisWeek }) => {
            // Determine pacing warning condition (25% capacity or less remaining, which means >= 75% Spent)
            const isWarningZone = weeklyPacingPercentage >= 75;
            // Determine healthy capacity (>50% remaining, which means < 50% Spent)
            const isHealthy = weeklyPacingPercentage < 50;

            // Determine bar color accordingly
            let progressBarColor = pool.color;
            if (isOverWeekly) {
              progressBarColor = '#EF4444'; // Red
            } else if (isWarningZone) {
              progressBarColor = '#EAB308'; // Amber/Yellow
            } else if (isHealthy) {
              progressBarColor = '#10B981'; // Crisp low-intensity Emerald Green
            }

            // Localized warning messages
            const pacingWarnings: Record<string, string> = {
              food: "Pacing alert: Stick to local BU12 stalls/mamaks to preserve your baseline.",
              cigarettes: "Pacing alert: Limit premium packs to sustain loose-stick discipline.",
              fun: "Pacing alert: Keep weekend activities low-cost to prevent a rollover deficit.",
              bills: "Pacing alert: Check smart-switch usage to keep utility overhead low.",
              petrol: "Pacing alert: Consolidate trips to sustain fuel allocation."
            };

            const pacingMsg = pacingWarnings[cat] || "Pacing alert: Avoid rollover deficit.";

            return (
              <div
                key={cat}
                id={`cat-metric-row-${cat}`}
                className="rounded-2xl border border-zinc-850/80 bg-zinc-900/50 backdrop-blur-md p-4 shadow-sm hover:border-zinc-800 transition-all duration-300 flex flex-col justify-between whitespace-normal"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2.5">
                    <h4 className="text-xs font-bold font-display text-zinc-100 capitalize flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: pool.color }} />
                      {pool.label}
                    </h4>
                  </div>

                  <div className="mb-3.5">
                    <span className="block text-[8px] font-mono font-bold tracking-wider text-zinc-500 uppercase">
                      Available Pool
                    </span>
                    <span className="text-lg font-mono tracking-normal font-semibold text-zinc-100 block">
                      RM {availablePool.toFixed(2)}
                    </span>
                    <p className="text-[9px] font-mono text-zinc-500 mt-0.5">
                      Limit: RM{catLimit} • Wkly Baseline: RM{(catLimit / 4).toFixed(2)}
                    </p>
                  </div>

                  {/* Metric A: Pure Weekly Pace Progress Bar */}
                  <div className="space-y-1.5">
                    {hasObligationLockedThisWeek ? (
                      <>
                        <div className="flex justify-between items-baseline text-[8px] font-mono text-zinc-400">
                          <span className="font-sans font-semibold">Status</span>
                          <span className="font-semibold text-zinc-300">Paid</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full overflow-hidden relative bg-zinc-950">
                          <div className="h-full rounded-full bg-zinc-700 w-full" />
                        </div>
                        <p className="text-[8px] font-medium text-zinc-400 flex items-center gap-0.5 font-mono">
                          Locked: Obligation recorded
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between items-baseline text-[8px] font-mono text-zinc-400">
                          <span className="font-sans font-semibold">Weekly Pace</span>
                          <span className={`font-semibold ${isOverWeekly ? 'text-rose-400 font-bold' : 'text-zinc-300'}`}>
                            RM{weeklySpent.toFixed(2)} ({weeklyPacingPercentage.toFixed(0)}%)
                          </span>
                        </div>

                        <div className="h-1.5 w-full rounded-full overflow-hidden relative bg-zinc-950">
                          <div
                            className="h-full rounded-full transition-all duration-1000 ease-out"
                            style={{
                              width: animate ? `${weeklyPacingPercentage}%` : '0%',
                              backgroundColor: progressBarColor,
                            }}
                          />
                        </div>

                        {isOverWeekly ? (
                          <p className="text-[8px] font-semibold text-rose-400 flex items-center gap-0.5 font-mono leading-tight">
                            Over limit by RM{Math.abs(weeklyRemaining).toFixed(2)}
                          </p>
                        ) : isWarningZone ? (
                          <div className="space-y-1">
                            <p className="text-[8px] font-medium text-yellow-400 flex items-center gap-0.5 font-mono leading-tight">
                              RM{weeklyRemaining.toFixed(2)} left.
                            </p>
                            <p className="text-[8px] leading-relaxed text-zinc-400 font-sans italic">
                              {pacingMsg}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[8px] font-medium text-emerald-400 flex items-center gap-0.5 font-mono leading-tight">
                            Pacing safe! RM{weeklyRemaining.toFixed(2)} left.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {cat === 'petrol' && pendingClaimsTotal > 0 && (
                  <div id="petrol-claims-reimbursement-container" className="mt-3 p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg flex flex-col gap-1.5 animate-fade-in">
                    <div className="text-left">
                      <p className="text-[9px] font-bold text-amber-300 font-sans">Claims Pending</p>
                      <p className="text-[8px] font-mono text-amber-400">RM {pendingClaimsTotal.toFixed(2)}</p>
                    </div>
                    <button
                      type="button"
                      id="settle-claim-btn"
                      onClick={async () => {
                        if (window.confirm(`Settle petrol claims of RM ${pendingClaimsTotal.toFixed(2)}?`)) {
                          try {
                            if (onAddExpense) {
                              await onAddExpense({
                                amount: pendingClaimsTotal,
                                category: 'income',
                                notes: `[Petrol Reimbursement] Settled claim of RM ${pendingClaimsTotal.toFixed(2)}`,
                                createdAt: new Date(),
                                type: 'income',
                                paymentMethod: 'card'
                              });
                            }
                            await clearPendingClaims(uid || 'simulated-guest-uid');
                            if (onRefreshPendingClaims) {
                              await onRefreshPendingClaims();
                            }
                          } catch (err: any) {
                            console.error(err);
                            alert(err?.message || 'Failed to settle petrol claims.');
                          }
                        }
                      }}
                      className="w-full py-1 bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-bold rounded text-[8px] uppercase tracking-wider cursor-pointer transition-all"
                    >
                      Settle
                    </button>
                  </div>
                )}

                {/* Metric B breakdown calculations */}
                <div className="mt-2.5 pt-2 border-t border-zinc-800/60 flex items-center justify-between text-[7px] text-zinc-500 font-mono">
                  <span>Audit Row</span>
                  <span className="text-[7px] text-zinc-400">
                    RM{availablePool.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Dynamic Custom Categories Cards */}
        {customCategoriesList.length > 0 && (
          <div className="mt-6 space-y-3 pt-3 border-t border-slate-100">
            <h4 className="text-[10px] uppercase tracking-wider font-bold text-slate-450 font-display">
              Active Surplus & Savings Pools (Custom)
            </h4>
                       {customCategoriesList.map(({ categoryName, initialAlloc, monthlySpent, weeklySpent, poolAtStartOfWeek, balanceLeft, velocityPercent, progressWidth, targetGoal, isSavingsGoal }) => {
              const isOverPool = !isSavingsGoal && velocityPercent > 100;
              const isGoalAchieved = isSavingsGoal && balanceLeft >= targetGoal;
              const isLocked = isSavingsGoal && isGoalAchieved && !unlockedGoals.includes(categoryName);

              return (
                <div
                  key={categoryName}
                  id={`custom-cat-metric-row-${categoryName}`}
                  className="relative rounded-2xl border border-zinc-850 bg-zinc-900/50 backdrop-blur-md p-4 shadow-sm hover:border-zinc-800 transition-all duration-300 overflow-hidden flex flex-col justify-between"
                >
                  {/* Goal Achieved corner badge */}
                  {isGoalAchieved && (
                    <div className="absolute top-3 right-3 z-10">
                      <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[8px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wider flex items-center gap-1 shadow-[0_0_10px_rgba(245,158,11,0.15)] animate-pulse">
                        🎯 GOAL ACHIEVED
                      </span>
                    </div>
                  )}

                  {/* Blurred wrap for all card details when safety-locked */}
                  <div className={isLocked ? "opacity-30 blur-[1.5px] transition-all duration-300 pointer-events-none" : "transition-all duration-300"}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3.5">
                      <div>
                        <h4 className="text-xs font-bold font-display text-zinc-100 capitalize flex items-center gap-1.5 flex-wrap">
                          <span className="h-2 w-2 rounded-full bg-pink-500" />
                          {categoryName}
                          {isSavingsGoal && (
                            <span className="bg-sky-500/10 text-sky-400 border border-sky-500/20 text-[8px] px-1.5 py-0.5 rounded uppercase font-bold tracking-wider">
                              Savings Goal
                            </span>
                          )}
                        </h4>
                        <p className="text-[10px] font-mono text-zinc-500 mt-0.5">
                          Initial Allocated: RM{initialAlloc.toFixed(2)} • Spent: RM{monthlySpent.toFixed(2)}
                        </p>
                      </div>

                      <div className="text-left sm:text-right pr-24">
                        <span className="block text-[8px] font-mono font-bold tracking-wider text-pink-400 uppercase">
                          Available Balance
                        </span>
                        <span className={`text-base font-mono tracking-normal font-semibold ${balanceLeft < 0 ? 'text-rose-400' : 'text-zinc-100'}`}>
                          RM {balanceLeft.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Secondary Metric: Usage Velocity Bar or Target Goal */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-baseline text-[8px] font-mono text-zinc-400">
                        <span className="font-sans font-semibold flex items-center gap-1">
                          {isSavingsGoal ? 'Savings Progress toward Target' : 'Usage Velocity'}
                        </span>
                        <span className={`font-semibold ${isOverPool ? 'text-rose-400 font-bold' : isGoalAchieved ? 'text-amber-400' : isSavingsGoal ? 'text-sky-400' : 'text-zinc-300'}`}>
                          {isSavingsGoal ? (
                            <>RM {balanceLeft.toFixed(2)} <span className="text-zinc-500 font-normal">/ RM {targetGoal.toFixed(2)} ({isGoalAchieved ? '100' : velocityPercent.toFixed(0)}%)</span></>
                          ) : (
                            <>RM {weeklySpent.toFixed(2)} <span className="text-zinc-500 font-normal">/ RM {poolAtStartOfWeek > 0 ? poolAtStartOfWeek.toFixed(2) : '0.00'} ({velocityPercent.toFixed(0)}%)</span></>
                          )}
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full overflow-hidden relative bg-zinc-950">
                        <div
                          className="h-full rounded-full transition-all duration-1000 ease-out"
                          style={{
                            width: animate ? `${isGoalAchieved ? 100 : progressWidth}%` : '0%',
                            background: isGoalAchieved 
                              ? 'linear-gradient(to right, #D97706, #F59E0B, #D97706)' 
                              : (isSavingsGoal ? '#0EA5E9' : (isOverPool ? '#EF4444' : '#EC4899')),
                          }}
                        />
                      </div>

                      {isGoalAchieved ? (
                        <p className="text-[8px] font-semibold text-amber-400 flex items-center gap-1 font-mono leading-tight">
                          Milestone goal for {categoryName} achieved!
                        </p>
                      ) : !isSavingsGoal && isOverPool ? (
                        <p className="text-[8px] font-semibold text-rose-400 flex items-center gap-1 font-mono leading-tight">
                          Over starting weekly pool by RM{Math.abs(poolAtStartOfWeek - weeklySpent).toFixed(2)}!
                        </p>
                      ) : !isSavingsGoal ? (
                        <p className="text-[8px] font-medium text-emerald-400 flex items-center gap-1 font-mono leading-tight">
                          Safe velocity! RM{Math.max(0, poolAtStartOfWeek - weeklySpent).toFixed(2)} left.
                        </p>
                      ) : null}
                    </div>

                    {/* Pool Balance breakdown audit trail */}
                    <div className="mt-3.5 pt-2 border-t border-zinc-800/60 flex flex-wrap items-center justify-between gap-2 text-[7px] text-zinc-500 font-mono">
                      <div>
                        <span className="font-semibold text-zinc-400">Live Formula: </span>
                        <span>Allocated RM{initialAlloc.toFixed(2)} - Expenses RM{monthlySpent.toFixed(2)} = Balance RM{balanceLeft.toFixed(2)}</span>
                      </div>
                      <span className="text-[7px] font-bold uppercase tracking-wider text-pink-400 bg-pink-500/10 px-1.5 py-0.5 rounded-sm border border-pink-500/20">
                        Surplus Pool Audit
                      </span>
                    </div>
                  </div>

                  {/* Safety Lock Controller Buttons Row (Placed OUTSIDE the blurred wrapper so the user can click it) */}
                  {isGoalAchieved && (
                    <div className="mt-4 pt-3.5 border-t border-zinc-800/60 flex items-center justify-between z-20">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-sans font-bold text-zinc-400">Safety Lock:</span>
                        <span className={`text-[8px] font-mono font-semibold px-2 py-0.5 rounded-full ${
                          unlockedGoals.includes(categoryName)
                            ? 'bg-red-500/10 text-red-400 border border-red-500/20'
                            : 'bg-amber-500/10 text-amber-400 border border-amber-500/20 shadow-sm animate-pulse'
                        }`}>
                          {unlockedGoals.includes(categoryName) ? '🔓 Ready to Spend' : '🔒 Secure Locked'}
                        </span>
                      </div>
                      
                      <button
                        type="button"
                        id={`toggle-unlock-${categoryName}`}
                        onClick={() => handleToggleUnlockGoal(categoryName)}
                        className={`px-3 py-1 text-[9px] font-extrabold rounded-lg uppercase tracking-wider transition-all duration-200 border cursor-pointer active:scale-95 ${
                          unlockedGoals.includes(categoryName)
                            ? 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-300'
                            : 'bg-emerald-500 hover:bg-emerald-600 border-transparent text-slate-950 shadow-md font-black'
                        }`}
                      >
                        {unlockedGoals.includes(categoryName) ? 'Re-Lock Space' : 'Unlock for Spending'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 5. Wealth & Savings Trackers Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
          {/* External Savings Vault Tracker */}
          <div 
            id="external-savings-vault-tracker"
            className="relative rounded-2xl border border-indigo-500/30 bg-zinc-900/50 backdrop-blur-md p-5 shadow-[0_0_15px_rgba(99,102,241,0.12)] hover:shadow-[0_0_20px_rgba(99,102,241,0.22)] ring-1 ring-indigo-500/10 transition-all duration-305 animate-fade-in flex flex-col justify-between"
          >
            <div className="flex items-center gap-3">
              <span className="p-2.5 bg-indigo-500/10 rounded-2xl text-indigo-400 block shadow-sm border border-indigo-500/20">
                <Landmark className="h-5 w-5 text-indigo-400" />
              </span>
              <div>
                <span className="text-[10px] font-bold text-indigo-400 tracking-wider uppercase bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full inline-block">
                  Vault Analytical Tracker
                </span>
                <h3 className="text-xs font-display font-black text-zinc-100 tracking-tight mt-0.5 uppercase">
                  External Savings Vault Tracker
                </h3>
              </div>
            </div>

            <div className="mt-4">
              <span className="text-[10px] font-semibold text-zinc-400 block uppercase tracking-wider font-mono">
                Total Transferred to Hard Savings
              </span>
              <div className="mt-1">
                <h2 className="text-2xl font-display font-black tracking-tight text-indigo-400">
                  RM {totalHardSavingsWithdrawn.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h2>
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-zinc-800/60 text-[10px] text-zinc-400 font-mono flex items-center justify-between">
              <span>Based on ledger withdrawals tagged to external bank accounts</span>
              <span className="text-indigo-400 font-bold uppercase tracking-wider text-[8px] bg-indigo-500/10 px-1.5 py-0.5 rounded-sm border border-indigo-550/20">
                Vault Milestone
              </span>
            </div>
               {/* Permanent Trading Capital Tracker */}
          <div 
            id="trading-capital-tracker"
            className="relative rounded-2xl border border-emerald-500/30 bg-zinc-900/50 backdrop-blur-md p-5 shadow-[0_0_15px_rgba(16,185,129,0.12)] hover:shadow-[0_0_20px_rgba(16,185,129,0.22)] ring-1 ring-emerald-500/10 transition-all duration-305 animate-fade-in flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-emerald-500/10 rounded-2xl text-emerald-400 block shadow-sm border border-emerald-500/20">
                    <TrendingUp className="h-5 w-5 text-emerald-400" />
                  </span>
                  <div>
                    <span className="text-[10px] font-bold text-emerald-400 tracking-wider uppercase bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full inline-block">
                      Investment Equity Record
                    </span>
                    <h3 className="text-xs font-display font-black text-zinc-100 tracking-tight mt-0.5 uppercase">
                      Permanent Trading Capital
                    </h3>
                  </div>
                </div>
                
                {/* Admin Gear Menu Trigger */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsTradingAdminMenuOpen(!isTradingAdminMenuOpen)}
                    className="p-2 rounded-xl bg-zinc-950/60 border border-zinc-850 hover:border-zinc-700 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-all cursor-pointer"
                    title="Administrative Actions"
                  >
                    <Settings className={`h-4.5 w-4.5 transition-transform duration-300 ${isTradingAdminMenuOpen ? 'rotate-45 text-emerald-400' : ''}`} />
                  </button>

                  {/* Dropdown absolute gear menu */}
                  {isTradingAdminMenuOpen && (
                    <div className="absolute right-0 top-11 z-30 w-44 rounded-xl bg-zinc-950 border border-zinc-800 p-1.5 shadow-xl shadow-black/80 flex flex-col gap-1 animate-fade-in">
                      <div className="px-2 py-1 text-[8px] font-mono font-bold text-zinc-500 uppercase tracking-wider border-b border-zinc-900 mb-1">
                        Broker Tools
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsTradingFormOpen(!isTradingFormOpen);
                          setIsReallocateFormOpen(false);
                          setIsProfitFormOpen(false);
                          setIsTradingAdminMenuOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                          isTradingFormOpen 
                            ? 'bg-emerald-500 text-slate-950' 
                            : 'text-zinc-300 hover:bg-zinc-905 hover:text-white'
                        }`}
                      >
                        {isTradingFormOpen ? '✕ Close Ledger' : 'Trade Ledger'}
                      </button>
                      <button
                        type="button"
                        id="trading-reallocate-funds-btn"
                        onClick={() => {
                          setIsReallocateFormOpen(!isReallocateFormOpen);
                          setIsTradingFormOpen(false);
                          setIsProfitFormOpen(false);
                          setIsTradingAdminMenuOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                          isReallocateFormOpen 
                            ? 'bg-sky-500 text-slate-950' 
                            : 'text-zinc-300 hover:bg-zinc-905 hover:text-white'
                        }`}
                      >
                        {isReallocateFormOpen ? '✕ Close Allocation' : 'Reallocate Funds'}
                      </button>
                      <button
                        type="button"
                        id="trading-log-profit-btn"
                        onClick={() => {
                          setIsProfitFormOpen(!isProfitFormOpen);
                          setIsTradingFormOpen(false);
                          setIsReallocateFormOpen(false);
                          setIsTradingAdminMenuOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                          isProfitFormOpen 
                            ? 'bg-amber-500 text-slate-950' 
                            : 'text-zinc-300 hover:bg-zinc-905 hover:text-white'
                        }`}
                      >
                        {isProfitFormOpen ? '✕ Close Profit' : 'Log Market Profit'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4">
                <span className="text-[9px] font-semibold text-zinc-400 block uppercase tracking-wider font-mono">
                  Total Trading Capital Assets
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <h2 className="text-2xl font-mono font-semibold tracking-normal text-emerald-400" id="trading-balance-display">
                    RM {tradingEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h2>
                  <span className="text-[10px] font-semibold text-zinc-500 font-mono">
                    (RM500/mo pacing)
                  </span>
                </div>
              </div>
            </div>

              {/* Collapsible manual ledger transactions form */}
              {isTradingFormOpen && (
                <form onSubmit={handleTradingSubmit} className="mt-4 p-3 bg-zinc-950 border border-zinc-850 rounded-xl space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 font-mono">
                      Log Broker Transaction
                    </span>
                    
                    <div className="flex rounded-md bg-zinc-900 border border-zinc-800 p-0.5 shadow-3xs">
                      <button
                        type="button"
                        onClick={() => {
                          setTradingType('deposit');
                          setTradingError(null);
                        }}
                        className={`px-2 py-0.5 text-[9px] font-bold rounded-sm transition-all cursor-pointer ${
                          tradingType === 'deposit' 
                            ? 'bg-emerald-500 text-slate-950 font-black shadow-xs' 
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Deposit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTradingType('withdraw');
                          setTradingError(null);
                        }}
                        className={`px-2 py-0.5 text-[9px] font-bold rounded-sm transition-all cursor-pointer ${
                          tradingType === 'withdraw' 
                            ? 'bg-rose-500 text-slate-950 font-black shadow-xs' 
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Withdraw
                      </button>
                    </div>
                  </div>

                  {tradingError && (
                    <div className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2 rounded-lg font-medium leading-normal font-mono">
                      ⚠️ {tradingError}
                    </div>
                  )}

                  {tradingSuccess && (
                    <div className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2 rounded-lg font-semibold leading-normal font-mono">
                      🎉 {tradingSuccess}
                    </div>
                  )}

                  {!tradingSuccess && (
                    <>
                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Amount (RM)
                        </label>
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 font-mono">
                            RM
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="0.00"
                            value={tradingAmount}
                            onChange={(e) => setTradingAmount(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs font-mono focus:outline-hidden focus:border-emerald-500 transition-colors"
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Reference / Broker Note
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Moomoo desk transfer, withdrawal..."
                          value={tradingNote}
                          onChange={(e) => setTradingNote(e.target.value)}
                          className="w-full px-3 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs focus:outline-hidden focus:border-emerald-500 transition-colors"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={tradingSubmitting}
                        className={`w-full py-1.5 text-[10px] font-bold uppercase tracking-wider text-white rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          tradingType === 'deposit' 
                            ? 'bg-emerald-600 hover:bg-emerald-500 hover:text-slate-950 active:scale-97' 
                            : 'bg-rose-605 hover:bg-rose-500 hover:text-slate-950 active:scale-97'
                        }`}
                      >
                        {tradingSubmitting ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin text-inherit" />
                            Processing...
                          </>
                        ) : (
                          <>
                            Confirm Ledger Adjustment
                          </>
                        )}
                      </button>
                    </>
                  )}
                </form>
              )}

              {/* Collapsible Reallocate Funds Form */}
              {isReallocateFormOpen && (
                <form onSubmit={handleReallocateSubmit} className="mt-4 p-3 bg-zinc-950 border border-zinc-850 rounded-xl space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 font-mono">
                      Reallocate Trading Capital
                    </span>
                    <span className="text-[8px] font-bold uppercase tracking-wider bg-sky-500/10 text-sky-400 px-1.5 py-0.5 rounded-sm border border-sky-500/20">
                      Internal Routing
                    </span>
                  </div>

                  {reallocateError && (
                    <div className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2 rounded-lg font-medium leading-normal animate-fade-in font-mono">
                      ⚠️ {reallocateError}
                    </div>
                  )}

                  {reallocateSuccess && (
                    <div className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2 rounded-lg font-semibold leading-normal animate-fade-in font-mono">
                      🎉 {reallocateSuccess}
                    </div>
                  )}

                  {!reallocateSuccess && (
                    <>
                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Amount to Move (RM)
                        </label>
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 font-mono">
                            RM
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={tradingEquity}
                            placeholder="0.00"
                            value={reallocateAmount}
                            onChange={(e) => setReallocateAmount(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs font-mono focus:outline-hidden focus:border-sky-500 transition-colors"
                            required
                          />
                        </div>
                        <span className="text-[9px] text-zinc-500 font-mono block">
                          Max available: RM {tradingEquity.toFixed(2)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Destination (Target Budget / Vault)
                        </label>
                        <select
                          value={reallocateDestination}
                          onChange={(e) => setReallocateDestination(e.target.value)}
                          className="w-full px-2 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs focus:outline-hidden focus:border-sky-500 transition-colors cursor-pointer"
                        >
                          {[
                            { value: 'food', label: 'Food (Core 5)' },
                            { value: 'cigarettes', label: 'Cigarettes (Core 5)' },
                            { value: 'fun', label: 'Fun (Core 5)' },
                            { value: 'bills', label: 'Bills (Core 5)' },
                            { value: 'petrol', label: 'Petrol (Core 5)' },
                            ...customCategories.map(cat => ({ value: cat, label: `${cat} (Custom Vault)` }))
                          ].map(opt => (
                            <option key={opt.value} value={opt.value} className="bg-zinc-950 text-zinc-105">
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Custom note (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Deficit coverage, surplus move..."
                          value={reallocateNote}
                          onChange={(e) => setReallocateNote(e.target.value)}
                          className="w-full px-3 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs focus:outline-hidden focus:border-sky-500 transition-colors"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={reallocateSubmitting}
                        className="w-full py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-950 bg-sky-400 hover:bg-sky-350 active:scale-97 shadow-3xs rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer font-sans"
                      >
                        {reallocateSubmitting ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin text-inherit" />
                            Processing Reallocation...
                          </>
                        ) : (
                          <>
                            Execute Reallocation
                          </>
                        )}
                      </button>
                    </>
                  )}
                </form>
              )}

              {/* Collapsible Log Market Profit Form */}
              {isProfitFormOpen && (
                <form onSubmit={handleProfitSubmit} className="mt-4 p-3 bg-zinc-950 border border-zinc-850 rounded-xl space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 font-mono">
                      Log Market Profit
                    </span>
                    <span className="text-[8px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded-sm border border-amber-500/20">
                      Profit Router
                    </span>
                  </div>

                  {profitError && (
                    <div className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2 rounded-lg font-medium leading-normal animate-fade-in font-mono">
                      ⚠️ {profitError}
                    </div>
                  )}

                  {profitSuccess && (
                    <div className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2 rounded-lg font-semibold leading-normal animate-fade-in font-mono">
                      🎉 {profitSuccess}
                    </div>
                  )}

                  {!profitSuccess && (
                     <>
                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Profit Amount (RM)
                        </label>
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 font-mono">
                            RM
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="0.00"
                            value={profitAmount}
                            onChange={(e) => setProfitAmount(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs font-mono focus:outline-hidden focus:border-amber-500 transition-colors"
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-bold text-zinc-500 uppercase font-mono block animate-fade-in">
                          Destination Routing
                        </label>
                        <select
                          value={profitDestination}
                          onChange={(e) => setProfitDestination(e.target.value)}
                          className="w-full px-2 py-1.5 bg-zinc-900/50 border border-zinc-800 text-zinc-100 placeholder-zinc-700 outline-none rounded-lg text-xs focus:outline-hidden focus:border-amber-500 transition-colors cursor-pointer"
                        >
                          <option value="trading_pool" className="bg-zinc-950 text-zinc-105">Trading Portfolio (Compound)</option>
                          <option value="food" className="bg-zinc-950 text-zinc-105">Active Food Pool (Inject)</option>
                          <option value="fun" className="bg-zinc-950 text-zinc-105">Active Fun Pool (Inject)</option>
                          <option value="hard_savings" className="bg-zinc-950 text-zinc-105">External Hard Savings Ledger</option>
                        </select>
                      </div>

                      <button
                        type="submit"
                        disabled={profitSubmitting}
                        className="w-full py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-950 bg-amber-400 hover:bg-amber-350 active:scale-97 shadow-3xs rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer font-sans"
                      >
                        {profitSubmitting ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin text-inherit" />
                            Logging Profit...
                          </>
                        ) : (
                          <>
                            Inject & Route Profit
                          </>
                        )}
                      </button>
                    </>
                  )}
                </form>
              )}
            </div>

            <div className="mt-3.5 pt-3 border-t border-zinc-800/60 text-[10px] text-zinc-400 font-mono flex items-center justify-between">
              <span>Accumulated trading base equity (surplus-router routed)</span>
              <span className="text-emerald-400 font-bold uppercase tracking-wider text-[8px] bg-emerald-500/10 px-1.5 py-0.5 rounded-sm border border-emerald-500/20">
                Trading Ledger
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Deposit salary/income modal dialog overlay */}
      {isDepositOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md">
          <div 
            id="deposit-salary-modal"
            className="w-full max-w-sm rounded-[24px] bg-zinc-900 shadow-2xl border border-zinc-805 overflow-hidden animate-slide-up"
          >
            <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-4 bg-zinc-950/40">
              <div className="flex items-center gap-2.5">
                <Landmark className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                <h3 className="font-display font-black text-sm text-zinc-100 tracking-tight">
                  Deposit Salary / Inflow
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBlueprintSummary(null);
                  setIsDepositOpen(false);
                  setIsPreviewingBlueprint(false);
                }}
                className="rounded-full p-1.5 hover:bg-zinc-800 text-zinc-500 hover:text-white transition-all cursor-pointer"
                title="Dismiss Modal"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {blueprintSummary ? (
              <div className="p-6 space-y-4 text-zinc-100">
                <div className="text-center flex flex-col items-center justify-center space-y-2">
                  <div className="h-10 w-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <CheckCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-display font-black text-sm tracking-tight text-white">Move Blueprint Applied!</h4>
                    <p className="text-[10px] text-zinc-500">RM3,000.00 nett inflow perfectly distributed across all obligations</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-2.5 text-xs font-mono">
                  <div className="flex justify-between items-center pb-2 border-b border-zinc-850">
                    <span className="text-zinc-500 font-sans font-bold uppercase tracking-wider text-[9px]">allocation category</span>
                    <span className="text-zinc-500 font-sans font-bold uppercase tracking-wider text-[9px]">amount (RM)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 font-semibold">Total Nett Inflow:</span>
                    <span className="text-emerald-400 font-bold">+RM3,000.00</span>
                  </div>
                  <div className="flex justify-between pl-3 pr-1 py-0.5 border-l-2 border-zinc-800 text-zinc-400">
                    <span>• Hard Savings:</span>
                    <span>-RM{(blueprintSummary?.hardSavings || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pl-3 pr-1 py-0.5 border-l-2 border-zinc-800 text-zinc-400">
                    <span>• Trading Equity Balance:</span>
                    <span>-RM{(blueprintSummary?.tradingPool || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pl-3 pr-1 py-0.5 border-l-2 border-zinc-800 text-zinc-400">
                    <span>• Mother's Allowance:</span>
                    <span>-RM{(blueprintSummary?.mothersAllowance || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pl-3 pr-1 py-0.5 border-l-2 border-emerald-500 text-zinc-300 font-bold bg-emerald-500/5 rounded px-1">
                    <span>• Core 5 Baselines loaded:</span>
                    <span className="text-emerald-400 font-bold">-RM{((blueprintSummary?.food || 0) + (blueprintSummary?.petrol || 0) + (blueprintSummary?.cigs || 0) + (blueprintSummary?.fun || 0) + (blueprintSummary?.bills || 0)).toFixed(2)}</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 pt-1 pl-6 text-[9px] text-zinc-550">
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-450 text-[8px]">Food</span>
                      <span>RM{blueprintSummary?.food}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-450 text-[8px]">Petrol</span>
                      <span>RM{blueprintSummary?.petrol}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-450 text-[8px]">Cigs</span>
                      <span>RM{blueprintSummary?.cigs}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-455 text-[8px]">Fun</span>
                      <span>RM{blueprintSummary?.fun}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-450 text-[8px]">Bills</span>
                      <span>RM{blueprintSummary?.bills}</span>
                    </div>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-dashed border-zinc-800 text-[10px]">
                    <span className="text-zinc-400 font-sans font-bold uppercase tracking-wider text-[9px]">remaining undistributed:</span>
                    <span className="text-emerald-400 font-bold">RM0.00</span>
                  </div>
                </div>

                <button
                  type="button"
                  id="close-blueprint-summary-btn"
                  onClick={() => {
                    setBlueprintSummary(null);
                    setIsDepositOpen(false);
                    setIsPreviewingBlueprint(false);
                  }}
                  className="w-full py-2.5 bg-emerald-500 text-zinc-950 hover:bg-emerald-600 text-xs font-black rounded-xl transition-all shadow-md active:scale-97 cursor-pointer text-center"
                >
                  Accept & Complete
                </button>
              </div>
            ) : depositSuccess ? (
              <div className="p-8 text-center flex flex-col items-center justify-center space-y-3">
                <CheckCircle className="h-10 w-10 text-emerald-400 shrink-0 animate-bounce" />
                <div>
                  <h4 className="font-bold text-white text-sm">Salary Deposited!</h4>
                  <p className="text-[10px] text-zinc-400 mt-0.5 font-mono">Your wallet reserves have been boosted instantly.</p>
                </div>
              </div>
            ) : isPreviewingBlueprint ? (
              <div className="p-5 space-y-4 text-zinc-100">
                <div className="flex flex-col text-left">
                  <span className="text-xs font-black tracking-tight text-white flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-emerald-400 animate-pulse shrink-0" />
                    Configure RM3,000 Inflow
                  </span>
                  <p className="text-[10px] text-zinc-500 mt-0.5">
                    Adjust allocations. The sum must perfect-fit exactly RM3,000.00.
                  </p>
                </div>

                {depositError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400 font-medium font-mono">
                    {depositError}
                  </div>
                )}

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  <div>
                    <h5 className="text-[8px] font-mono text-zinc-500 font-bold uppercase tracking-wider mb-2">Commitments & Wealth</h5>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-0.5">
                        <label className="text-[9px] font-semibold text-zinc-400">Hard Savings</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-hard-savings"
                            value={bpHardSavings === 0 ? '' : bpHardSavings}
                            onChange={(e) => setBpHardSavings(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <label className="text-[9px] font-semibold text-zinc-400">Trading Capital</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-trading-pool"
                            value={bpTradingCapital === 0 ? '' : bpTradingCapital}
                            onChange={(e) => setBpTradingCapital(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5 col-span-2">
                        <label className="text-[9px] font-semibold text-zinc-400">Family Allowance (Mother's)</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-mothers-allowance"
                            value={bpFamilyAllowance === 0 ? '' : bpFamilyAllowance}
                            onChange={(e) => setBpFamilyAllowance(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h5 className="text-[8px] font-mono text-zinc-500 font-bold uppercase tracking-wider mb-2">Liquid Core Categories</h5>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-0.5">
                        <label className="text-[9px] font-semibold text-zinc-400">Food (Core)</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-food"
                            value={bpFood === 0 ? '' : bpFood}
                            onChange={(e) => setBpFood(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <label className="text-[9px] font-semibold text-zinc-400">Petrol</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-petrol"
                            value={bpPetrol === 0 ? '' : bpPetrol}
                            onChange={(e) => setBpPetrol(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <label className="text-[9px] font-semibold text-zinc-400">Cigarettes</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-cigarettes"
                            value={bpCigs === 0 ? '' : bpCigs}
                            onChange={(e) => setBpCigs(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <label className="text-[9px] font-semibold text-zinc-400">Fun</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-fun"
                            value={bpFun === 0 ? '' : bpFun}
                            onChange={(e) => setBpFun(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5 col-span-2">
                        <label className="text-[9px] font-semibold text-zinc-400">Bills</label>
                        <div className="relative rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center transition-all focus-within:border-emerald-500 animate-fade-in">
                          <span className="pl-3 text-xs font-mono font-bold text-zinc-650 select-none">RM</span>
                          <input
                            type="number"
                            step="10"
                            id="preset-bills"
                            value={bpBills === 0 ? '' : bpBills}
                            onChange={(e) => setBpBills(parseVal(e.target.value))}
                            className="w-full border-none bg-transparent py-2 pl-1 pr-3 font-bold font-mono text-xs text-white outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Remainder Pool Tracker with quick commands */}
                <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-805 flex flex-col gap-2">
                  <div className="flex justify-between items-baseline">
                    <span className="text-[9px] font-sans font-bold uppercase text-zinc-500 tracking-wider">Unallocated Inflow Pool</span>
                    <span className={`font-mono text-xs font-bold ${
                      Math.abs(3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills)) < 0.01 
                        ? 'text-emerald-400 bg-emerald-500/10 px-2 py-0.5 border border-emerald-500/20 rounded-lg text-[9px]' 
                        : (3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills)) > 0 
                        ? 'text-amber-400 animate-pulse' 
                        : 'text-rose-450 animate-pulse font-extrabold'
                    }`}>
                      {Math.abs(3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills)) < 0.01 ? '✓ Balanced' : `RM${(3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills)).toFixed(2)} Surplus`}
                    </span>
                  </div>

                  {(3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills)) > 0.01 && (
                    <div className="flex flex-col gap-1 mt-1">
                      <span className="text-[8px] font-semibold font-mono text-zinc-500 uppercase">Quick allocate surplus:</span>
                      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          id="assign-remainder-trading-btn"
                          onClick={() => setBpTradingCapital(prev => Number((prev + (3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills))).toFixed(2)))}
                          className="py-1 px-1 text-[9px] font-bold bg-zinc-900 border border-zinc-850 hover:bg-zinc-800 hover:text-white text-zinc-300 rounded-lg transition-all text-center cursor-pointer"
                        >
                          + Trading
                        </button>
                        <button
                          type="button"
                          id="assign-remainder-savings-btn"
                          onClick={() => setBpHardSavings(prev => Number((prev + (3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills))).toFixed(2)))}
                          className="py-1 px-1 text-[9px] font-bold bg-zinc-900 border border-zinc-850 hover:bg-zinc-800 hover:text-white text-zinc-300 rounded-lg transition-all text-center cursor-pointer"
                        >
                          + Savings
                        </button>
                        <button
                          type="button"
                          id="assign-remainder-food-btn"
                          onClick={() => setBpFood(prev => Number((prev + (3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills))).toFixed(2)))}
                          className="py-1 px-1 text-[9px] font-bold bg-zinc-900 border border-zinc-850 hover:bg-zinc-800 hover:text-white text-zinc-300 rounded-lg transition-all text-center cursor-pointer"
                        >
                          + Food
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-zinc-800 flex flex-col gap-2">
                  <button
                    type="button"
                    id="confirm-distribute-btn"
                    disabled={Math.abs(3000 - (bpHardSavings + bpTradingCapital + bpFamilyAllowance + bpFood + bpPetrol + bpCigs + bpFun + bpBills)) > 0.01 || isApplyingBlueprint}
                    onClick={handleExecuteBlueprint}
                    className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-all active:scale-95 text-center"
                  >
                    {isApplyingBlueprint ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        <span>Applying Custom Plan...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span>Confirm and Distribute Plan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewingBlueprint(false);
                      setDepositError(null);
                    }}
                    className="w-full py-2 bg-transparent border border-zinc-850 text-zinc-400 hover:bg-zinc-850 hover:text-zinc-200 text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                  >
                    Cancel Blueprint Preview
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleDepositSubmit} className="p-5 space-y-4">
                {/* 19.7 Blueprint quick action button at the top */}
                <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1 text-left">
                    <span className="text-[10px] font-sans font-bold text-white flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-450 shrink-0" />
                      One-Tap Move Blueprint
                    </span>
                    <p className="text-[9px] text-zinc-500 leading-normal font-sans">
                      Automatically execute the corrected RM3,000 nett distribution across all savings, equity, commitments & spending pools.
                    </p>
                  </div>
                  <button
                    type="button"
                    id="apply-blueprint-btn"
                    disabled={isApplyingBlueprint || isDepositing}
                    onClick={handleOpenBlueprintPreview}
                    className="w-full py-2.5 px-3 bg-zinc-900 hover:bg-zinc-805 disabled:opacity-50 text-emerald-400 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-zinc-805 cursor-pointer active:scale-95 transition-all text-center"
                  >
                    {isApplyingBlueprint ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        <span>Applying Blueprint...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span>Apply RM3,000 Move Blueprint</span>
                      </>
                    )}
                  </button>
                </div>

                {depositError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-450 font-medium font-mono">
                    {depositError}
                  </div>
                )}

                {/* Deposit Destination Selector */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 block tracking-wider">
                    Deposit Target Pool
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDepositPaymentMethod('card')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        depositPaymentMethod === 'card'
                          ? 'bg-zinc-900 border-zinc-700 text-emerald-450 font-extrabold shadow-md'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Digital Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositPaymentMethod('cash')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        depositPaymentMethod === 'cash'
                          ? 'bg-zinc-900 border-zinc-700 text-amber-400 font-extrabold shadow-md'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Physical Cash
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 block tracking-wider">
                    Deposit Amount (RM)
                  </label>
                  <div className="relative rounded-xl border border-zinc-805 focus-within:border-emerald-500 bg-zinc-950 overflow-hidden flex items-center transition-all">
                    <span className="pl-3.5 text-sm font-bold font-mono text-zinc-550 select-none">RM</span>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 1590.00"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      required
                      className="w-full border-none bg-transparent py-2.5 pl-1.5 pr-4 text-sm font-bold font-mono text-zinc-100 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 focus-within:relative z-10">
                  <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">
                    Execution Status
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDepositExecution('immediate')}
                      className={`flex-1 py-1.5 text-[10px] font-extrabold rounded-lg transition-all border cursor-pointer ${
                        depositExecution === 'immediate'
                          ? 'bg-zinc-900 text-emerald-400 border-zinc-800'
                          : 'bg-zinc-950 text-zinc-550 border-zinc-850/80 hover:bg-zinc-900'
                      }`}
                    >
                      Process Immediately
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositExecution('post_date')}
                      className={`flex-1 py-1.5 text-[10px] font-extrabold rounded-lg transition-all border cursor-pointer ${
                        depositExecution === 'post_date'
                          ? 'bg-zinc-900 text-amber-400 border-zinc-800'
                          : 'bg-zinc-950 text-zinc-550 border-zinc-850/80 hover:bg-zinc-900'
                      }`}
                    >
                      Post-Date (Pending)
                    </button>
                  </div>
                  {depositExecution === 'post_date' && (
                    <div className="mt-2.5">
                      <label className="text-[8px] font-mono font-bold text-zinc-500 uppercase block mb-1">Target Calendar Date</label>
                      <input
                        type="date"
                        value={depositDate}
                        onChange={(e) => setDepositDate(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs font-mono font-bold text-zinc-300 focus:border-emerald-500 outline-none"
                        required
                      />
                      <div className="mt-1 text-[8px] text-amber-400 font-medium font-mono">
                        Included in balance calculation after designated date.
                      </div>
                    </div>
                  )}
                </div>

                <p className="text-[9px] text-zinc-500 leading-relaxed font-sans">
                  The pre-filled value matches your expected net monthly credit of RM{getTotalMonthlyBudget(budgetConfig).toFixed(2)}. Submitting records directly to ledger.
                </p>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDepositOpen(false)}
                    className="flex-1 py-2.5 bg-transparent border border-zinc-850 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isDepositing}
                    className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {isDepositing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Depositing...</span>
                      </>
                    ) : (
                      <span>Deposit Funds</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Force Adjust Balance Modal */}
      {isAdjustOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-sm animate-fade-in animate-duration-150">
          <div 
            id="force-adjust-balance-modal"
            className="w-full max-w-sm rounded-[24px] bg-zinc-900 border border-zinc-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4 bg-zinc-900/50">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                <h3 className="font-display font-black text-sm text-white tracking-tight">
                  Force Adjust Balance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAdjustOpen(false);
                  setAdjustError(null);
                }}
                className="rounded-full p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {adjustSuccess ? (
              <div className="p-8 text-center flex flex-col items-center justify-center space-y-3">
                <CheckCircle className="h-10 w-10 text-emerald-400 shrink-0 animate-bounce" />
                <div>
                  <h4 className="font-bold text-white text-sm">Ledger Adjusted!</h4>
                  <p className="text-[10px] text-zinc-400 mt-0.5 font-mono">Your ledger calibration transaction has been recorded.</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAdjustSubmit} className="p-5 space-y-4">
                {adjustError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400 font-medium font-mono">
                    {adjustError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 block tracking-wider">
                    Adjustment Direction
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAdjustType('add')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        adjustType === 'add'
                          ? 'bg-zinc-950 border-emerald-500 text-emerald-400 font-extrabold'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Increase (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdjustType('subtract')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        adjustType === 'subtract'
                          ? 'bg-zinc-950 border-rose-500 text-rose-450 font-extrabold'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Decrease (-)
                    </button>
                  </div>
                </div>

                {/* Adjust Pool Selector */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 block tracking-wider">
                    Adjustment Target Pool
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAdjustPaymentMethod('card')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        adjustPaymentMethod === 'card'
                          ? 'bg-zinc-950 border-emerald-500 text-emerald-400 font-extrabold'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Digital Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdjustPaymentMethod('cash')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        adjustPaymentMethod === 'cash'
                          ? 'bg-zinc-950 border-emerald-500 text-amber-400 font-extrabold'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Physical Cash
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 block tracking-wider">
                    Adjustment Amount (RM)
                  </label>
                  <div className="relative rounded-xl border border-zinc-800 focus-within:border-emerald-505 bg-zinc-950 overflow-hidden flex items-center transition-all">
                    <span className="pl-3.5 text-sm font-bold font-mono text-zinc-500 select-none">RM</span>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 20.00"
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      required
                      className="w-full border-none bg-transparent py-2.5 pl-1.5 pr-4 text-sm font-bold font-mono text-zinc-100 outline-none animate-fade-in"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 block tracking-wider">
                    Reconciliation notes
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cash flow correction"
                    value={adjustNotes}
                    onChange={(e) => setAdjustNotes(e.target.value)}
                    className="w-full rounded-xl border border-zinc-805 bg-zinc-950 py-2.5 px-3.5 text-xs text-zinc-100 outline-none focus:border-emerald-500 placeholder-zinc-600 transition-all font-sans"
                  />
                </div>

                <p className="text-[9px] text-zinc-500 leading-relaxed font-sans">
                  Adjustment record directly reconciles available balances and system tracking parameters.
                </p>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdjustOpen(false);
                      setAdjustError(null);
                    }}
                    className="flex-1 py-2.5 bg-transparent border border-zinc-850 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAdjusting}
                    className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    {isAdjusting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Applying...</span>
                      </>
                    ) : (
                      <span>Apply Adjust</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Ad-Hoc Extra Income Modal */}
      {isExtraIncomeOpen && (
        <div id="extra-income-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-sm animate-fade-in animate-duration-150">
          <div 
            id="extra-income-modal-sheet"
            className="w-full max-w-sm rounded-[24px] bg-zinc-900 border border-zinc-805 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pm px-5 py-4 bg-zinc-900/50">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4.5 w-4.5 text-indigo-400 shrink-0" />
                <h3 className="font-display font-black text-sm text-white tracking-tight">
                  + Add Extra Income (Ad-Hoc)
                </h3>
              </div>
              <button
                type="button"
                id="close-extra-income-modal"
                onClick={() => {
                  setIsExtraIncomeOpen(false);
                  setExtraIncomeError(null);
                }}
                className="rounded-full p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {extraIncomeSuccess ? (
              <div className="p-8 text-center flex flex-col items-center justify-center space-y-3">
                <CheckCircle className="h-10 w-10 text-indigo-400 shrink-0 animate-bounce" />
                <div>
                  <h4 className="font-bold text-white text-sm">Income Deposited Successfully!</h4>
                  <p className="text-[10px] text-zinc-400 mt-0.5 font-mono">The ad-hoc income has been routed and logged.</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleExtraIncomeSubmit} className="p-5 space-y-4">
                {extraIncomeError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400 font-medium font-mono">
                    {extraIncomeError}
                  </div>
                )}

                {/* Amount input */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-505 block tracking-wider">
                    Income Inflow Amount (RM)
                  </label>
                  <div className="relative rounded-xl border border-zinc-800 focus-within:border-indigo-455 bg-zinc-950 overflow-hidden flex items-center transition-all">
                    <span className="pl-3.5 text-sm font-bold font-mono text-zinc-500 select-none">RM</span>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={extraIncomeAmount}
                      onChange={(e) => setExtraIncomeAmount(e.target.value)}
                      required
                      className="w-full border-none bg-transparent py-2.5 pl-1.5 pr-4 text-sm font-bold font-mono text-zinc-100 outline-none"
                    />
                  </div>
                </div>

                {/* Source note input */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-505 block tracking-wider">
                    Source / Note Reference
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sold old monitor, Side gig"
                    value={extraIncomeNote}
                    onChange={(e) => setExtraIncomeNote(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 px-3.5 text-xs text-zinc-150 outline-none focus:border-indigo-400 placeholder-zinc-650 transition-all font-sans"
                  />
                </div>

                {/* Target sub-account (Payment method / route) */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-505 block tracking-wider">
                    Target Inflow Sub-Wallet
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setExtraIncomePaymentMethod('card')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        extraIncomePaymentMethod === 'card'
                          ? 'bg-zinc-950 border-indigo-500 text-indigo-400 font-extrabold shadow-sm'
                          : 'bg-zinc-950 text-zinc-505 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Digital Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtraIncomePaymentMethod('cash')}
                      className={`py-2 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer ${
                        extraIncomePaymentMethod === 'cash'
                          ? 'bg-zinc-950 border-amber-550 text-amber-400 font-extrabold shadow-sm'
                          : 'bg-zinc-950 text-zinc-505 border-zinc-850 hover:bg-zinc-900'
                      }`}
                    >
                      Physical Cash
                    </button>
                  </div>
                </div>

                {/* Destination dropdown */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold uppercase text-zinc-505 block tracking-wider">
                    Destination Routing
                  </label>
                  <select
                    id="extra-income-destination"
                    value={extraIncomeRouting}
                    onChange={(e) => setExtraIncomeRouting(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 px-3.5 text-xs text-zinc-200 outline-none focus:border-indigo-400 transition-all font-mono"
                  >
                    <optgroup label="Month-End Float">
                      <option value="surplus_pool">Month-End Surplus Pool (Hold floating)</option>
                    </optgroup>
                    <optgroup label="Compounding Equity">
                      <option value="trading_pool">Direct to Trading Pool (Compounding Equity)</option>
                    </optgroup>
                    <optgroup label="Core Active Weekly Topups">
                      <option value="category:food">Food & Groceries Pool</option>
                      <option value="category:fun">Fun & Entertainment Pool</option>
                      <option value="category:cigarettes">Cigarettes / Smokes Pool</option>
                      <option value="category:petrol">Petrol & Transport Pool</option>
                      <option value="category:bills">Utility & Bills Pool</option>
                    </optgroup>
                    <optgroup label="Custom Vaults / Goals">
                      {customCategories.map(vault => (
                        <option key={vault} value={`custom_vault:${vault}`}>Goal Vault: {vault}</option>
                      ))}
                      <option value="new_vault">+ Create New Goal Vault...</option>
                    </optgroup>
                  </select>
                </div>

                {/* Conditional create new vault */}
                {extraIncomeRouting === 'new_vault' && (
                  <div className="space-y-1.5 animate-fade-in animate-duration-150">
                    <label className="text-[9px] font-mono font-bold uppercase text-zinc-505 block tracking-wider">
                      New Goal Vault Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Trip to Bali, Emergency Fund"
                      value={newVaultName}
                      onChange={(e) => setNewVaultName(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 px-3.5 text-xs text-zinc-150 outline-none focus:border-indigo-400 placeholder-zinc-700 transition-all font-sans"
                    />
                  </div>
                )}

                <p className="text-[9px] text-zinc-505 leading-relaxed font-sans">
                  The deposit directly routes atomic inflow allocations and registers in the master audit ledger trail.
                </p>

                {/* Cancel & Submit */}
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsExtraIncomeOpen(false);
                      setExtraIncomeError(null);
                    }}
                    className="flex-1 py-2.5 bg-transparent border border-zinc-850 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isExtraIncomeSubmitting}
                    className="flex-1 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    {isExtraIncomeSubmitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>Lodge Income</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
