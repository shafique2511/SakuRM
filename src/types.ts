export interface Timestamp {
  seconds: number;
  nanoseconds: number;
  toDate: () => Date;
  isEqual: (other: any) => boolean;
}

export type ExpenseCategory = 'food' | 'cigarettes' | 'fun' | 'bills' | 'petrol';

export interface Expense {
  id: string;
  amount: number;
  category: ExpenseCategory | 'income' | string;
  notes: string;
  createdAt: Timestamp;
  type?: 'expense' | 'withdrawal' | 'income' | 'ad_hoc_income' | 'adjustment' | 'atm_withdrawal' | 'trading_reallocation';
  paymentMethod?: 'card' | 'cash';
  quantity?: number;
  status?: 'pending' | 'cleared';
  executionDate?: Timestamp;
  isPrimaryObligation?: boolean;
  hasChangeDeficit?: boolean;
}

export interface BudgetPool {
  category: ExpenseCategory;
  monthlyLimit: number;
  weeklyTarget: number;
  label: string;
  color: string;
  icon: string;
}

export interface MonthlyBudget {
  foodAlloc: number;
  cigsAlloc: number;
  funBaseAlloc: number;
  billsAlloc?: number; // added for completeness but baseline is fixed at RM50/week
  petrolAlloc?: number; // fifth core pool
  funSurplusRollover: number;
  hasRoutedSurplus?: boolean;
  surplusAmount?: number;
  funSplitAmount?: number;
  customCategoryName?: string;
  customCategoryAlloc?: number;
  savingsAlloc?: number;
  customCategoryAllocs?: Record<string, number>;
  customCategoryTargets?: Record<string, number>;
  negativeSurpluses?: Record<string, number>;
  tradingCapitalAllocated?: boolean;
  tradingCapitalAlloc?: number;
}

export interface BudgetConfig {
  food_base: number;
  cigs_base: number;
  fun_base: number;
  bills_base: number;
  petrol_base: number;
}

export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  food_base: 600,
  cigs_base: 200,
  fun_base: 300,
  bills_base: 200,
  petrol_base: 200,
};

export const getBudgetPools = (config: BudgetConfig = DEFAULT_BUDGET_CONFIG): Record<ExpenseCategory, BudgetPool> => ({
  food: {
    category: 'food',
    monthlyLimit: config.food_base,
    weeklyTarget: config.food_base / 4,
    label: 'Food & Groceries',
    color: '#F59E0B',
    icon: 'Utensils',
  },
  cigarettes: {
    category: 'cigarettes',
    monthlyLimit: config.cigs_base,
    weeklyTarget: config.cigs_base / 4,
    label: 'Cigarettes / Smokes',
    color: '#EF4444',
    icon: 'Flame',
  },
  fun: {
    category: 'fun',
    monthlyLimit: config.fun_base,
    weeklyTarget: config.fun_base / 4,
    label: 'Fun & Entertainment',
    color: '#3B82F6',
    icon: 'Sparkles',
  },
  bills: {
    category: 'bills',
    monthlyLimit: config.bills_base,
    weeklyTarget: config.bills_base / 4,
    label: 'Utility & Bills',
    color: '#8B5CF6',
    icon: 'Receipt',
  },
  petrol: {
    category: 'petrol',
    monthlyLimit: config.petrol_base ?? 200,
    weeklyTarget: (config.petrol_base ?? 200) / 4,
    label: 'Petrol & Transport',
    color: '#06B6D4',
    icon: 'Car',
  },
});

export const getTotalMonthlyBudget = (config: BudgetConfig = DEFAULT_BUDGET_CONFIG) => {
  return config.food_base + config.cigs_base + config.fun_base + config.bills_base + (config.petrol_base ?? 200);
};

export interface CustomCategory {
  id: string;
  name: string;
  allocated: number;
}


