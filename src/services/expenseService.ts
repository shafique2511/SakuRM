import { supabase, isSupabaseConfigured } from '../supabase';
import { Expense, MonthlyBudget, BudgetConfig, DEFAULT_BUDGET_CONFIG } from '../types';

// Custom Type to support Timestamp compatible interfaces
export interface MockTimestamp {
  seconds: number;
  nanoseconds: number;
  toDate: () => Date;
  isEqual: (other: any) => boolean;
  valueOf: () => string;
}

export const createMockTimestamp = (date: Date): MockTimestamp => {
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => date,
    isEqual: (other: any) => other && other.seconds === Math.floor(date.getTime() / 1000),
    valueOf: () => date.getTime().toString(),
  };
};

export const parseDatabaseDate = (dateStr: string | null | undefined): MockTimestamp => {
  if (!dateStr) return createMockTimestamp(new Date());
  return createMockTimestamp(new Date(dateStr));
};

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface SupabaseErrorInfo {
  error: string;
  operationType: OperationType;
  table: string | null;
  userId: string | null;
}

function handleSupabaseError(error: unknown, operationType: OperationType, table: string | null, userId: string | null) {
  const errInfo: SupabaseErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    userId,
    operationType,
    table,
  };
  console.error('Supabase Data Access Error Context:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// For Local storage fallback of monthly budgets (Guest / simulated modes)
const getLocalMonthlyBudgets = (): Record<string, MonthlyBudget> => {
  const cached = localStorage.getItem('saku_monthly_budgets');
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      return {};
    }
  }
  return {};
};

const saveLocalMonthlyBudgets = (budgets: Record<string, MonthlyBudget>) => {
  localStorage.setItem('saku_monthly_budgets', JSON.stringify(budgets));
};

// Map schemas to database entities
function mapExpenseFromDB(row: any): Expense {
  return {
    id: row.id,
    amount: Number(row.amount || 0),
    category: row.category,
    notes: row.notes || '',
    type: row.type || 'expense',
    paymentMethod: row.payment_method || undefined,
    quantity: row.quantity !== null && row.quantity !== undefined ? Number(row.quantity) : undefined,
    status: row.status || undefined,
    executionDate: row.execution_date ? parseDatabaseDate(row.execution_date) : undefined,
    isPrimaryObligation: row.is_primary_obligation ?? undefined,
    hasChangeDeficit: row.has_change_deficit ?? undefined,
    createdAt: parseDatabaseDate(row.created_at) as any
  };
}

function mapExpenseToDB(uid: string, exp: any) {
  return {
    id: exp.id,
    uid,
    amount: exp.amount,
    category: exp.category,
    notes: exp.notes || '',
    type: exp.type || 'expense',
    payment_method: exp.paymentMethod || null,
    quantity: exp.quantity !== undefined ? exp.quantity : null,
    status: exp.status || null,
    execution_date: exp.executionDate ? new Date(exp.executionDate.seconds * 1000).toISOString() : null,
    is_primary_obligation: exp.isPrimaryObligation || false,
    has_change_deficit: exp.hasChangeDeficit || false,
    created_at: exp.createdAt ? new Date(exp.createdAt.seconds * 1000).toISOString() : new Date().toISOString()
  };
}

function mapBudgetFromDB(row: any): MonthlyBudget {
  return {
    foodAlloc: Number(row.food_alloc ?? 0),
    cigsAlloc: Number(row.cigs_alloc ?? 0),
    funBaseAlloc: Number(row.fun_base_alloc ?? 0),
    billsAlloc: row.bills_alloc ? Number(row.bills_alloc) : undefined,
    petrolAlloc: row.petrol_alloc ? Number(row.petrol_alloc) : undefined,
    funSurplusRollover: row.fun_surplus_rollover ? Number(row.fun_surplus_rollover) : undefined,
    hasRoutedSurplus: row.has_routed_surplus ?? undefined,
    surplusAmount: row.surplus_amount ? Number(row.surplus_amount) : undefined,
    funSplitAmount: row.fun_split_amount ? Number(row.fun_split_amount) : undefined,
    customCategoryName: row.custom_category_name || undefined,
    customCategoryAlloc: row.custom_category_alloc ? Number(row.custom_category_alloc) : undefined,
    savingsAlloc: row.savings_alloc ? Number(row.savings_alloc) : undefined,
    customCategoryAllocs: row.custom_category_allocs || {}
  };
}

function mapBudgetToDB(uid: string, month: string, budget: MonthlyBudget) {
  return {
    id: `${uid}:${month}`,
    uid,
    month,
    food_alloc: budget.foodAlloc,
    cigs_alloc: budget.cigsAlloc,
    fun_base_alloc: budget.funBaseAlloc,
    bills_alloc: budget.billsAlloc || null,
    petrol_alloc: budget.petrolAlloc || null,
    fun_surplus_rollover: budget.funSurplusRollover || 0,
    has_routed_surplus: budget.hasRoutedSurplus || false,
    surplus_amount: budget.surplusAmount || 0,
    fun_split_amount: budget.funSplitAmount || 0,
    custom_category_name: budget.customCategoryName || '',
    custom_category_alloc: budget.customCategoryAlloc || 0,
    savings_alloc: budget.savingsAlloc || 0,
    custom_category_allocs: budget.customCategoryAllocs || {},
    updated_at: new Date().toISOString()
  };
}

export function mapConfigFromDB(row: any): BudgetConfig {
  return {
    food_base: Number(row.food_base ?? DEFAULT_BUDGET_CONFIG.food_base),
    cigs_base: Number(row.cigs_base ?? DEFAULT_BUDGET_CONFIG.cigs_base),
    fun_base: Number(row.fun_base ?? DEFAULT_BUDGET_CONFIG.fun_base),
    bills_base: row.bills_base !== null && row.bills_base !== undefined ? Number(row.bills_base) : DEFAULT_BUDGET_CONFIG.bills_base,
    petrol_base: row.petrol_base !== null && row.petrol_base !== undefined ? Number(row.petrol_base) : DEFAULT_BUDGET_CONFIG.petrol_base,
  };
}

export function mapConfigToDB(uid: string, config: BudgetConfig) {
  return {
    uid,
    food_base: config.food_base,
    cigs_base: config.cigs_base,
    fun_base: config.fun_base,
    bills_base: config.bills_base,
    petrol_base: config.petrol_base,
    updated_at: new Date().toISOString()
  };
}

/**
 * checkAndApplyRollover
 * Verifies if there is a budget document for the current active month YYYY-MM.
 * If not, computes leftovers from previous month's allocations and initializes.
 */
export async function checkAndApplyRollover(uid: string, budgetConfig: BudgetConfig = DEFAULT_BUDGET_CONFIG): Promise<MonthlyBudget> {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();
  const currentMonthStr = `${currentYear}-${(currentMonth + 1).toString().padStart(2, '0')}`;

  // Local/Guest mode fallback
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const allLocalBudgets = getLocalMonthlyBudgets();
    if (allLocalBudgets[currentMonthStr]) {
      return allLocalBudgets[currentMonthStr];
    }
    
    const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const prevYear = prevMonthDate.getFullYear();
    const prevMonth = prevMonthDate.getMonth();
    const prevMonthStr = `${prevYear}-${(prevMonth + 1).toString().padStart(2, '0')}`;
    
    const prevBudget = allLocalBudgets[prevMonthStr] || {
      foodAlloc: budgetConfig.food_base,
      cigsAlloc: budgetConfig.cigs_base,
      funBaseAlloc: budgetConfig.fun_base,
      billsAlloc: budgetConfig.bills_base,
      petrolAlloc: budgetConfig.petrol_base,
      funSurplusRollover: 0,
    };
    
    const carriedAllocs = { ...(prevBudget.customCategoryAllocs || {}) };
    if (prevBudget.customCategoryName && prevBudget.customCategoryAlloc) {
      carriedAllocs[prevBudget.customCategoryName] = (carriedAllocs[prevBudget.customCategoryName] || 0) + prevBudget.customCategoryAlloc;
    }
    
    const cachedExpensesStr = localStorage.getItem('saku_expenses') || '[]';
    let localExpenses: any[] = [];
    try {
      localExpenses = JSON.parse(cachedExpensesStr);
    } catch (e) {}
    
    let foodSpent = 0;
    let cigsSpent = 0;
    let funSpent = 0;
    let billsSpent = 0;
    let petrolSpent = 0;
    localExpenses.forEach((e: any) => {
      const d = e.createdAtSeconds ? new Date(e.createdAtSeconds * 1000) : new Date(e.createdAt || Date.now());
      if (d.getFullYear() === prevYear && d.getMonth() === prevMonth) {
        if (e.category === 'food') foodSpent += e.amount || 0;
        else if (e.category === 'cigarettes') cigsSpent += e.amount || 0;
        else if (e.category === 'fun') funSpent += e.amount || 0;
        else if (e.category === 'bills') billsSpent += e.amount || 0;
        else if (e.category === 'petrol') petrolSpent += e.amount || 0;
      }
    });
    
    const leftoverFood = Math.max(0, prevBudget.foodAlloc - foodSpent);
    const leftoverCigs = Math.max(0, prevBudget.cigsAlloc - cigsSpent);
    const leftoverFun = Math.max(0, (prevBudget.funBaseAlloc + (prevBudget.funSurplusRollover || 0)) - funSpent);
    const leftoverBills = Math.max(0, (prevBudget.billsAlloc || budgetConfig.bills_base) - billsSpent);
    const leftoverPetrol = Math.max(0, (prevBudget.petrolAlloc || budgetConfig.petrol_base) - petrolSpent);
    const calculatedSurplus = leftoverFood + leftoverCigs + leftoverFun + leftoverBills + leftoverPetrol;
    
    const newBudget: MonthlyBudget = {
      foodAlloc: budgetConfig.food_base,
      cigsAlloc: budgetConfig.cigs_base,
      funBaseAlloc: budgetConfig.fun_base,
      billsAlloc: budgetConfig.bills_base,
      petrolAlloc: budgetConfig.petrol_base,
      funSurplusRollover: 0,
      hasRoutedSurplus: calculatedSurplus <= 0,
      surplusAmount: calculatedSurplus,
      funSplitAmount: 0,
      customCategoryName: '',
      customCategoryAlloc: 0,
      savingsAlloc: 0,
      customCategoryAllocs: carriedAllocs
    };
    
    allLocalBudgets[currentMonthStr] = newBudget;
    saveLocalMonthlyBudgets(allLocalBudgets);
    return newBudget;
  }

  // Supabase Implementation
  try {
    const { data: currentBudget, error: fetchErr } = await supabase
      .from('monthly_budgets')
      .select('*')
      .eq('uid', uid)
      .eq('month', currentMonthStr)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (currentBudget) {
      return mapBudgetFromDB(currentBudget);
    }

    // Previous month info
    const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const prevYear = prevMonthDate.getFullYear();
    const prevMonth = prevMonthDate.getMonth();
    const prevMonthStr = `${prevYear}-${(prevMonth + 1).toString().padStart(2, '0')}`;

    const { data: prevBudgetRow, error: prevBudgetErr } = await supabase
      .from('monthly_budgets')
      .select('*')
      .eq('uid', uid)
      .eq('month', prevMonthStr)
      .maybeSingle();

    if (prevBudgetErr) throw prevBudgetErr;

    let foodLimit = budgetConfig.food_base;
    let cigsLimit = budgetConfig.cigs_base;
    let funLimit = budgetConfig.fun_base;
    let billsLimit = budgetConfig.bills_base;
    let petrolLimit = budgetConfig.petrol_base;
    let carriedAllocs: Record<string, number> = {};

    if (prevBudgetRow) {
      const parsedPrev = mapBudgetFromDB(prevBudgetRow);
      foodLimit = parsedPrev.foodAlloc;
      cigsLimit = parsedPrev.cigsAlloc;
      funLimit = parsedPrev.funBaseAlloc + (parsedPrev.funSurplusRollover || 0);
      billsLimit = parsedPrev.billsAlloc ?? budgetConfig.bills_base;
      petrolLimit = parsedPrev.petrolAlloc ?? budgetConfig.petrol_base;
      carriedAllocs = { ...(parsedPrev.customCategoryAllocs || {}) };
      if (parsedPrev.customCategoryName && parsedPrev.customCategoryAlloc) {
        carriedAllocs[parsedPrev.customCategoryName] = (carriedAllocs[parsedPrev.customCategoryName] || 0) + parsedPrev.customCategoryAlloc;
      }
    }

    const startOfPrevMonthStr = new Date(prevYear, prevMonth, 1).toISOString();
    const endOfPrevMonthStr = new Date(currentYear, currentMonth, 1).toISOString();

    const { data: prevExpenses, error: prevExpErr } = await supabase
      .from('expenses')
      .select('*')
      .eq('uid', uid)
      .gte('created_at', startOfPrevMonthStr)
      .lt('created_at', endOfPrevMonthStr);

    if (prevExpErr) throw prevExpErr;

    let foodSpent = 0;
    let cigsSpent = 0;
    let funSpent = 0;
    let billsSpent = 0;
    let petrolSpent = 0;

    prevExpenses?.forEach(row => {
      const item = mapExpenseFromDB(row);
      const amt = item.amount || 0;
      if (item.category === 'food') foodSpent += amt;
      else if (item.category === 'cigarettes') cigsSpent += amt;
      else if (item.category === 'fun') funSpent += amt;
      else if (item.category === 'bills') billsSpent += amt;
      else if (item.category === 'petrol') petrolSpent += amt;
    });

    const leftoverFood = Math.max(0, foodLimit - foodSpent);
    const leftoverCigs = Math.max(0, cigsLimit - cigsSpent);
    const leftoverFun = Math.max(0, funLimit - funSpent);
    const leftoverBills = Math.max(0, billsLimit - billsSpent);
    const leftoverPetrol = Math.max(0, petrolLimit - petrolSpent);
    const calculatedSurplus = leftoverFood + leftoverCigs + leftoverFun + leftoverBills + leftoverPetrol;

    const newBudget: MonthlyBudget = {
      foodAlloc: budgetConfig.food_base,
      cigsAlloc: budgetConfig.cigs_base,
      funBaseAlloc: budgetConfig.fun_base,
      billsAlloc: budgetConfig.bills_base,
      petrolAlloc: budgetConfig.petrol_base,
      funSurplusRollover: 0,
      hasRoutedSurplus: calculatedSurplus <= 0,
      surplusAmount: calculatedSurplus,
      funSplitAmount: 0,
      customCategoryName: '',
      customCategoryAlloc: 0,
      savingsAlloc: 0,
      customCategoryAllocs: carriedAllocs
    };

    const { error: insertErr } = await supabase
      .from('monthly_budgets')
      .upsert(mapBudgetToDB(uid, currentMonthStr, newBudget));

    if (insertErr) throw insertErr;

    return newBudget;
  } catch (error) {
    handleSupabaseError(error, OperationType.GET, 'monthly_budgets', uid);
    throw error;
  }
}

/**
 * saveMonthlyBudget
 */
export async function saveMonthlyBudget(uid: string, monthId: string, budget: MonthlyBudget): Promise<void> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const allLocalBudgets = getLocalMonthlyBudgets();
    allLocalBudgets[monthId] = budget;
    saveLocalMonthlyBudgets(allLocalBudgets);
    return;
  }

  try {
    const { error } = await supabase
      .from('monthly_budgets')
      .upsert(mapBudgetToDB(uid, monthId, budget));

    if (error) throw error;
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'monthly_budgets', uid);
    throw error;
  }
}

/**
 * addExpense
 */
export async function addExpense(uid: string, expense: Omit<Expense, 'id' | 'createdAt'>): Promise<string> {
  const finalId = Date.now().toString();
  const simulatedExpense: any = {
    ...expense,
    id: finalId,
    createdAt: createMockTimestamp(new Date())
  };

  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return finalId;
  }

  try {
    const dbPayload = mapExpenseToDB(uid, simulatedExpense);
    const { error } = await supabase
      .from('expenses')
      .insert(dbPayload);

    if (error) throw error;
    return finalId;
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'expenses', uid);
    throw error;
  }
}

/**
 * getMonthExpenses
 */
export async function getMonthExpenses(uid: string): Promise<Expense[]> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return [];
  }

  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('uid', uid)
      .gte('created_at', startOfMonth);

    if (error) throw error;
    return (data || []).map(mapExpenseFromDB);
  } catch (error) {
    handleSupabaseError(error, OperationType.GET, 'expenses', uid);
    throw error;
  }
}

/**
 * getWeekExpenses
 */
export async function getWeekExpenses(uid: string): Promise<Expense[]> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return [];
  }

  try {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const startOfWeek = new Date(now.setDate(diff));
    startOfWeek.setHours(0, 0, 0, 0);

    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('uid', uid)
      .gte('created_at', startOfWeek.toISOString());

    if (error) throw error;
    return (data || []).map(mapExpenseFromDB);
  } catch (error) {
    handleSupabaseError(error, OperationType.GET, 'expenses', uid);
    throw error;
  }
}

export interface CustomCategoryDoc {
  id: string;
  name: string;
  createdAt?: MockTimestamp;
}

/**
 * getCustomCategories
 */
export async function getCustomCategories(uid: string): Promise<CustomCategoryDoc[]> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const cached = localStorage.getItem('saku_custom_categories');
    return cached ? JSON.parse(cached) : [];
  }

  try {
    const { data, error } = await supabase
      .from('custom_categories')
      .select('*')
      .eq('uid', uid);

    if (error) throw error;
    return (data || []).map(row => ({
      id: row.id,
      name: row.name,
      createdAt: parseDatabaseDate(row.created_at)
    }));
  } catch (error) {
    handleSupabaseError(error, OperationType.GET, 'custom_categories', uid);
    throw error;
  }
}

/**
 * addCustomCategory
 */
export async function addCustomCategory(uid: string, name: string): Promise<CustomCategoryDoc> {
  const normName = name.trim();
  const catId = normName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');

  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const cached = localStorage.getItem('saku_custom_categories');
    const list: CustomCategoryDoc[] = cached ? JSON.parse(cached) : [];
    if (!list.some(c => c.name.toLowerCase() === normName.toLowerCase())) {
      const newCat = { id: catId, name: normName };
      list.push(newCat);
      localStorage.setItem('saku_custom_categories', JSON.stringify(list));
      return newCat;
    }
    return list.find(c => c.name.toLowerCase() === normName.toLowerCase())!;
  }

  try {
    const { error } = await supabase
      .from('custom_categories')
      .upsert({
        id: catId,
        uid,
        name: normName,
        created_at: new Date().toISOString()
      });

    if (error) throw error;
    return { id: catId, name: normName };
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'custom_categories', uid);
    throw error;
  }
}

/**
 * getTradingEquity
 */
export async function getTradingEquity(uid: string): Promise<number> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const localVal = localStorage.getItem('saku_trading_equity');
    return localVal ? parseFloat(localVal) : 0;
  }

  try {
    const { data, error } = await supabase
      .from('trading_equity')
      .select('*')
      .eq('uid', uid)
      .maybeSingle();

    if (error) throw error;
    if (data) {
      return Number(data.balance || 0);
    }
    return 0;
  } catch (error) {
    handleSupabaseError(error, OperationType.GET, 'trading_equity', uid);
    return 0;
  }
}

/**
 * addTradingEquity
 */
export async function addTradingEquity(uid: string, amount: number): Promise<number> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const localVal = localStorage.getItem('saku_trading_equity');
    const current = localVal ? parseFloat(localVal) : 0;
    const next = parseFloat((current + amount).toFixed(2));
    localStorage.setItem('saku_trading_equity', next.toString());
    return next;
  }

  try {
    const current = await getTradingEquity(uid);
    const next = parseFloat((current + amount).toFixed(2));

    const { error } = await supabase
      .from('trading_equity')
      .upsert({
        uid,
        balance: next,
        updated_at: new Date().toISOString()
      });

    if (error) throw error;
    return next;
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'trading_equity', uid);
    throw error;
  }
}

export interface PendingClaim {
  id: string;
  amount: number;
  notes: string;
  createdAt?: any;
}

/**
 * getPendingClaims
 */
export async function getPendingClaims(uid: string): Promise<PendingClaim[]> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const cached = localStorage.getItem('saku_pending_claims');
    return cached ? JSON.parse(cached) : [];
  }

  try {
    const { data, error } = await supabase
      .from('pending_claims')
      .select('*')
      .eq('uid', uid);

    if (error) throw error;
    return (data || []).map(row => ({
      id: row.id,
      amount: Number(row.amount || 0),
      notes: row.notes || '',
      createdAt: row.created_at
    }));
  } catch (error) {
    handleSupabaseError(error, OperationType.GET, 'pending_claims', uid);
    return [];
  }
}

/**
 * addPendingClaim
 */
export async function addPendingClaim(uid: string, amount: number, notes: string): Promise<PendingClaim> {
  const claimId = Date.now().toString();
  const newClaim: PendingClaim = {
    id: claimId,
    amount,
    notes,
  };

  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    const cached = localStorage.getItem('saku_pending_claims');
    const list: PendingClaim[] = cached ? JSON.parse(cached) : [];
    list.push(newClaim);
    localStorage.setItem('saku_pending_claims', JSON.stringify(list));
    return newClaim;
  }

  try {
    const { error } = await supabase
      .from('pending_claims')
      .upsert({
        id: claimId,
        uid,
        amount,
        notes,
        created_at: new Date().toISOString()
      });

    if (error) throw error;
    return newClaim;
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'pending_claims', uid);
    throw error;
  }
}

/**
 * clearPendingClaims
 */
export async function clearPendingClaims(uid: string): Promise<void> {
  if (!uid || uid === 'simulated-guest-uid' || uid === 'simulated-google-uid' || uid.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    localStorage.removeItem('saku_pending_claims');
    return;
  }

  try {
    const { error } = await supabase
      .from('pending_claims')
      .delete()
      .eq('uid', uid);

    if (error) throw error;
  } catch (error) {
    handleSupabaseError(error, OperationType.DELETE, 'pending_claims', uid);
    throw error;
  }
}

/**
 * Sync from Supabase or Local Storage fallback
 */
export async function syncUserData(userId: string): Promise<{ expenses: Expense[], config: BudgetConfig | undefined }> {
  let expenses: Expense[] = [];
  let config: BudgetConfig | undefined = undefined;

  if (!userId || userId === 'simulated-guest-uid' || userId === 'simulated-google-uid' || userId.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return { expenses, config };
  }

  try {
    // 1. Fetch budget config
    const { data: configRow, error: configErr } = await supabase
      .from('budget_configs')
      .select('*')
      .eq('uid', userId)
      .maybeSingle();

    if (!configErr && configRow) {
      config = mapConfigFromDB(configRow);
    }

    // 2. Fetch all expenses
    const { data: expenseRows, error: expenseErr } = await supabase
      .from('expenses')
      .select('*')
      .eq('uid', userId)
      .order('created_at', { ascending: false });

    if (!expenseErr && expenseRows) {
      expenses = expenseRows.map(mapExpenseFromDB);
    }

    return { expenses, config };
  } catch (e) {
    console.error('Failed to sync user data from Supabase:', e);
    return { expenses, config };
  }
}

/**
 * deleteUserExpense
 */
export async function deleteUserExpense(userId: string, expenseId: string): Promise<void> {
  if (!userId || userId === 'simulated-guest-uid' || userId === 'simulated-google-uid' || userId.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return;
  }

  try {
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('uid', userId);

    if (error) throw error;
  } catch (error) {
    handleSupabaseError(error, OperationType.DELETE, 'expenses', userId);
    throw error;
  }
}

/**
 * saveUserBudgetConfig
 */
export async function saveUserBudgetConfig(userId: string, config: BudgetConfig): Promise<void> {
  if (!userId || userId === 'simulated-guest-uid' || userId === 'simulated-google-uid' || userId.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return;
  }

  try {
    const { error } = await supabase
      .from('budget_configs')
      .upsert(mapConfigToDB(userId, config));

    if (error) throw error;
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'budget_configs', userId);
    throw error;
  }
}

/**
 * saveUserExpense
 */
export async function saveUserExpense(userId: string, expense: Expense): Promise<void> {
  if (!userId || userId === 'simulated-guest-uid' || userId === 'simulated-google-uid' || userId.startsWith('simulated-uid-') || !supabase || !isSupabaseConfigured) {
    return;
  }

  try {
    const dbPayload = mapExpenseToDB(userId, expense);
    const { error } = await supabase
      .from('expenses')
      .upsert(dbPayload);

    if (error) throw error;
  } catch (error) {
    handleSupabaseError(error, OperationType.WRITE, 'expenses', userId);
    throw error;
  }
}
