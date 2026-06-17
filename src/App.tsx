import React, { useState, useEffect } from 'react';
import { isSupabaseConfigured } from './supabase';
import { authService } from './services/authService';
import { Expense, ExpenseCategory, MonthlyBudget, BudgetConfig, DEFAULT_BUDGET_CONFIG, getBudgetPools, getTotalMonthlyBudget, Timestamp } from './types';
import { 
  checkAndApplyRollover, 
  getPendingClaims, 
  clearPendingClaims, 
  PendingClaim, 
  saveMonthlyBudget,
  syncUserData,
  deleteUserExpense,
  saveUserBudgetConfig,
  saveUserExpense,
  createMockTimestamp
} from './services/expenseService';
import Header from './components/Header';
import BudgetOverview from './components/BudgetOverview';
import DashboardView from './components/DashboardView';
import RecentActivity from './components/RecentActivity';
import ExpenseForm from './components/ExpenseForm';
import QuickLogForm from './components/QuickLogForm';
import ExpenseList from './components/ExpenseList';
import { WithdrawalModal } from './components/WithdrawalModal';
import { SurplusRouterModal } from './components/SurplusRouterModal';
import BudgetConfigPanel from './components/BudgetConfigPanel';
import { Wallet, Landmark, TrendingUp, Info, LayoutDashboard, History, Sliders, LogOut } from 'lucide-react';
import { initRetentionAuditer, updateLastActiveTimestamp } from './utils/notifications';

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
  console.error('Supabase Error Context:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showForcedRouterModal, setShowForcedRouterModal] = useState(false);
  const [isWithdrawalOpen, setIsWithdrawalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ uid: string; email: string | null } | null>(null);
  const [currentBudget, setCurrentBudget] = useState<MonthlyBudget>({
    foodAlloc: 600,
    cigsAlloc: 200,
    funBaseAlloc: 590,
    funSurplusRollover: 0
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authError, setAuthError] = useState('');
  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig>(DEFAULT_BUDGET_CONFIG);
  const [pendingClaims, setPendingClaims] = useState<PendingClaim[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'ledger' | 'configure'>('dashboard');
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const interval = setInterval(() => {
        setNotifPermission(Notification.permission);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, []);

  const requestNotifPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const permission = await Notification.requestPermission();
        setNotifPermission(permission);
      } catch (e) {
        console.warn("Could not request notification permissions:", e);
      }
    }
  };

  const refreshPendingClaims = async (userIdStr?: string) => {
    const uid = userIdStr || (currentUser ? currentUser.uid : 'simulated-guest-uid');
    try {
      const claims = await getPendingClaims(uid);
      setPendingClaims(claims);
    } catch (e) {
      console.error("Error refreshing pending claims:", e);
    }
  };

  // Initial local storage defaults
  const getInitialBackup = (): Expense[] => {
    const historicalInitialState: Expense[] = [
      {
        id: 'init-1',
        amount: 45.50,
        category: 'food',
        notes: 'Groceries at Lotus\'s Store 🛒',
        createdAt: createMockTimestamp(new Date(2026, 5, 2)), // June 2 2026
      },
      {
        id: 'init-2',
        amount: 17.50,
        category: 'cigarettes',
        notes: 'Loose cigs & lighter purchases',
        createdAt: createMockTimestamp(new Date(2026, 5, 4)), // June 4 2026
      },
      {
        id: 'init-3',
        amount: 85.00,
        category: 'fun',
        notes: 'Theme Park Tickets with friends 🎢',
        createdAt: createMockTimestamp(new Date(2026, 5, 10)), // June 10 2026
      },
      {
        id: 'init-4',
        amount: 12.00,
        category: 'food',
        notes: 'Mamak Nasi Kandar Lunch 🍛',
        createdAt: createMockTimestamp(new Date(2026, 5, 11)), // June 11 2026
      }
    ];

    const cached = localStorage.getItem('saku_expenses');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        return parsed.map((item: any) => ({
          ...item,
          createdAt: createMockTimestamp(new Date(item.createdAtSeconds * 1000 || item.createdAt)),
        }));
      } catch (err) {
        console.error('Error reading localStorage cached expenses', err);
        return historicalInitialState;
      }
    }
    return historicalInitialState;
  };

  // Initialize Retention audits & notifications
  useEffect(() => {
    const cleanup = initRetentionAuditer();
    return () => {
      if (cleanup) cleanup();
    };
  }, []);

  // Auth subscriber if Supabase is active
  useEffect(() => {
    const initLocalAndAuth = async () => {
      setIsLoading(true);
      if (!isSupabaseConfigured) {
        setCurrentUser(null);
        setExpenses(getInitialBackup());
        await refreshPendingClaims('simulated-guest-uid');
        try {
          const b = await checkAndApplyRollover('simulated-guest-uid', budgetConfig);
          setCurrentBudget(b);
        } catch (e) {
          console.error("Local sandbox budget rollover failure:", e);
        }
        setIsLoading(false);
        return;
      }

      const unsub = authService.onAuthStateChanged(async (user) => {
        setIsLoading(true);
        if (user) {
          setCurrentUser({ uid: user.uid, email: user.email });
          const config = await syncFromSupabase(user.uid);
          await refreshPendingClaims(user.uid);
          try {
            const b = await checkAndApplyRollover(user.uid, config || budgetConfig);
            setCurrentBudget(b);
          } catch (e) {
            console.error("Server-side budget rollover check crashed:", e);
          }
        } else {
          setCurrentUser(null);
          setExpenses(getInitialBackup());
          await refreshPendingClaims('simulated-guest-uid');
          try {
            const b = await checkAndApplyRollover('simulated-guest-uid', budgetConfig);
            setCurrentBudget(b);
          } catch (e) {
            console.error("Local guest budget check crashed:", e);
          }
        }
        setIsLoading(false);
      });

      return unsub;
    };

    let unsubFn: (() => void) | undefined;
    initLocalAndAuth().then(unsub => {
      if (unsub) unsubFn = unsub;
    });

    return () => {
      if (unsubFn) unsubFn();
    };
  }, []);

  // Sync state with local cache when offline
  useEffect(() => {
    if (!currentUser) {
      const serializable = expenses.map(e => ({
        id: e.id,
        amount: e.amount,
        category: e.category,
        notes: e.notes,
        type: e.type || 'expense',
        paymentMethod: e.paymentMethod,
        createdAtSeconds: e.createdAt ? e.createdAt.seconds : Math.floor(Date.now() / 1000),
      }));
      localStorage.setItem('saku_expenses', JSON.stringify(serializable));
    }
  }, [expenses, currentUser]);

  // Read items from Supabase
  const syncFromSupabase = async (userId: string) => {
    if (!isSupabaseConfigured) return undefined;
    try {
      const { expenses: items, config: fetchedConfig } = await syncUserData(userId);
      if (fetchedConfig) {
        setBudgetConfig(fetchedConfig);
      }
      setExpenses(items);
      return fetchedConfig;
    } catch (error) {
      handleSupabaseError(error, OperationType.GET, 'expenses', userId);
    }
  };

  // Handle addition of a new spend
  const handleAddExpense = async (data: { amount: number; category: ExpenseCategory | 'income' | string; notes: string; createdAt: Date; type?: 'expense' | 'withdrawal' | 'income' | 'ad_hoc_income' | 'adjustment' | 'atm_withdrawal' | 'trading_reallocation'; paymentMethod?: 'card' | 'cash'; quantity?: number; status?: 'pending' | 'cleared'; executionDate?: Date; isPrimaryObligation?: boolean; hasChangeDeficit?: boolean; }) => {
    updateLastActiveTimestamp();
    const id = Date.now().toString();
    const ts = createMockTimestamp(data.createdAt);
    
    // Automate Cash Change Rounding Deficits
    const isChangeDeficit = data.paymentMethod === 'cash' && data.amount % 1 !== 0 && data.type !== 'income' && data.type !== 'ad_hoc_income' && data.type !== 'adjustment';
    
    const newExpense: Expense = {
      id,
      amount: data.amount,
      category: data.category,
      notes: data.notes,
      createdAt: ts,
      type: data.type || 'expense',
      paymentMethod: data.paymentMethod,
      quantity: data.quantity,
      status: data.status,
      executionDate: data.executionDate ? createMockTimestamp(data.executionDate) : undefined,
      isPrimaryObligation: data.isPrimaryObligation,
      hasChangeDeficit: data.hasChangeDeficit || isChangeDeficit,
    };

    if (isSupabaseConfigured && currentUser) {
      try {
        await saveUserExpense(currentUser.uid, newExpense);
        setExpenses((prev) => [newExpense, ...prev]);
      } catch (error) {
        handleSupabaseError(error, OperationType.WRITE, 'expenses', currentUser.uid);
      }
    } else {
      // Fallback local storage
      setExpenses((prev) => [newExpense, ...prev]);
    }
  };

  // Handle deletions
  const handleDeleteExpense = async (id: string) => {
    if (isSupabaseConfigured && currentUser) {
      try {
        await deleteUserExpense(currentUser.uid, id);
        setExpenses((prev) => prev.filter((item) => item.id !== id));
      } catch (error) {
        handleSupabaseError(error, OperationType.DELETE, 'expenses', currentUser.uid);
      }
    } else {
      setExpenses((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleSaveBudgetConfig = async (newConfig: BudgetConfig) => {
    setBudgetConfig(newConfig);
    if (isSupabaseConfigured && currentUser) {
      try {
        await saveUserBudgetConfig(currentUser.uid, newConfig);
      } catch (error) {
        console.error('Failed to save budget config to Supabase', error);
      }
    }
  };

  const handleUpdateBudget = async (updatedBudget: MonthlyBudget) => {
    setCurrentBudget(updatedBudget);
    const monthId = `${new Date().getFullYear()}-${(new Date().getMonth() + 1).toString().padStart(2, '0')}`;
    const targetUid = currentUser ? currentUser.uid : 'simulated-guest-uid';
    try {
      await saveMonthlyBudget(targetUid, monthId, updatedBudget);
    } catch (e) {
      console.error("Failed to persist updated monthly budget allocation:", e);
    }
  };

  // Simulated clean Auth Popup handler for local developers
  const handleAuthTrigger = () => {
    setIsAuthOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    
    if (isSupabaseConfigured) {
      try {
        if (authMode === 'signin') {
          await authService.signInWithEmail(authEmail, authPassword);
        } else {
          await authService.signUpWithEmail(authEmail, authPassword);
        }
        setIsAuthOpen(false);
        setAuthPassword('');
      } catch (err: any) {
        setAuthError(err?.message || 'Authentication failed. Please check your credentials.');
      }
    } else {
      // Local simulated login
      if (authEmail.includes('@') && authPassword.length >= 6) {
        const simulatedUid = 'simulated-uid-' + authEmail.split('@')[0];
        setCurrentUser({ uid: simulatedUid, email: authEmail });
        setIsAuthOpen(false);
      } else {
        setAuthError('Please enter a valid email and a password of at least 6 characters.');
      }
    }
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured) {
      await authService.signOut();
    } else {
      setCurrentUser(null);
      setExpenses(getInitialBackup());
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    if (isSupabaseConfigured) {
      try {
        await authService.signInWithGoogle();
        setIsAuthOpen(false);
      } catch (err: any) {
        console.error("Google sign in error: ", err);
        setAuthError(err?.message || 'Failed to authenticate with Google.');
      }
    } else {
      setCurrentUser({ uid: 'simulated-google-uid', email: 'guest.user@example.com' });
      setIsAuthOpen(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
          <p className="text-xs font-semibold text-slate-400 font-mono">Securing vault...</p>
        </div>
      </div>
    );
  }

  // Task 1: Check Firebase Auth wrapping and display landing page if not authenticated
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-6">
        <div className="my-auto max-w-sm mx-auto w-full space-y-8 py-8">
          {/* Logo Branding */}
          <div className="space-y-3 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-xl shadow-emerald-500/10">
              <Wallet className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
                SakuRM
              </h1>
              <p className="text-xs text-slate-400">
                A minimalist fluid pool for your smart monthly allocations
              </p>
            </div>
          </div>

          {/* Budget Pool Structure Rules Details card */}
          <div className="rounded-2xl bg-slate-905 border border-slate-900 bg-slate-900/50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 font-bold uppercase tracking-wider">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Target Monthly Pool: RM{getTotalMonthlyBudget(budgetConfig)}
            </div>
            
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
                <span className="block text-[10px] font-bold text-amber-400 uppercase">Food</span>
                <span className="block text-xs font-bold text-white mt-0.5">RM{budgetConfig.food_base}</span>
                <span className="block text-[8px] text-slate-500">RM{(budgetConfig.food_base/4).toFixed(2)}/wk</span>
              </div>
              <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
                <span className="block text-[10px] font-bold text-red-400 uppercase">Smokes</span>
                <span className="block text-xs font-bold text-white mt-0.5">RM{budgetConfig.cigs_base}</span>
                <span className="block text-[8px] text-slate-500">RM{(budgetConfig.cigs_base/4).toFixed(2)}/wk</span>
              </div>
              <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
                <span className="block text-[10px] font-bold text-sky-405 uppercase">Fun</span>
                <span className="block text-xs font-bold text-white mt-0.5">RM{budgetConfig.fun_base}</span>
                <span className="block text-[8px] text-slate-500">RM{(budgetConfig.fun_base/4).toFixed(2)}/wk</span>
              </div>
            </div>
          </div>

          {/* Unified Credentials Form & Action Portal */}
          <div className="space-y-4">
            {authError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400 font-medium">
                {authError}
              </div>
            )}

            {/* Google Sign-In trigger */}
            <button
              onClick={handleGoogleSignIn}
              id="google-login-landing-btn"
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900 py-3.5 text-xs font-bold text-slate-200 hover:bg-slate-800 transition-all cursor-pointer shadow-md"
            >
              <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12.24 10.285V14.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.86-3.577-7.86-8s3.53-8 7.86-8c2.46 0 4.105 1.025 5.047 1.926l3.257-3.133C18.455 1.91 15.65 1 12.24 1 6.056 1 1.054 6.03 1.054 12.2s5.002 11.2 11.186 11.2c6.458 0 10.766-4.537 10.766-10.96 0-.738-.078-1.3-.176-1.854H12.24z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-2">
              <div className="h-px w-full bg-slate-900" />
              <span className="text-[10px] uppercase font-bold text-slate-600 font-mono">or email credentials</span>
              <div className="h-px w-full bg-slate-900" />
            </div>

            {/* Email login forms */}
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="space-y-1">
                <input
                  type="email"
                  placeholder="Email Address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 py-3 px-3.5 text-xs text-slate-100 placeholder-slate-705 outline-none focus:border-slate-700 transition-all"
                />
              </div>

              <div className="space-y-1">
                <input
                  type="password"
                  placeholder="Secret Password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  required
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 py-3 px-3.5 text-xs text-slate-100 placeholder-slate-705 outline-none focus:border-slate-700 transition-all"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-500 py-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 active:scale-98 transition-colors cursor-pointer"
              >
                {authMode === 'signin' ? 'Verify & Sign In' : 'Register New Account'}
              </button>

              <div className="flex items-center justify-between text-[11px] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                    setAuthError('');
                  }}
                  className="font-bold text-slate-400 hover:text-white"
                >
                  {authMode === 'signin' ? "Don't have an account? Sign Up" : "Have an account? Sign In"}
                </button>

                {/* Instant trial Sandbox Bypass */}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentUser({ uid: 'simulated-guest-uid', email: 'guest.mode@sa.ku' });
                  }}
                  className="font-bold text-emerald-500 hover:text-emerald-400 underline decoration-dotted underline-offset-4"
                >
                  Skip: Sandbox Trial
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Home Screen install helper prompting advice */}
        <div className="text-[10px] text-slate-500 font-mono text-center max-w-xs mx-auto py-4">
          Open standard browser options and tap <strong className="text-slate-400">"Add to Home Screen"</strong> to install as a full standalone pocket PWA.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row pb-20 md:pb-0">
      
      {/* Desktop Left-Hand Vertical Navigation Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col shrink-0 border-r border-zinc-900 bg-zinc-900/40 backdrop-blur-md p-6 justify-between min-h-screen sticky top-0 z-30">
        <div className="space-y-8">
          {/* Logo Branding */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/10">
              <Wallet className="h-5.5 w-5.5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-black tracking-tight text-white leading-none">SakuRM</h1>
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 block mt-1">
                Pocket Budget Pool
              </span>
            </div>
          </div>

          {/* Nav Links Tabs */}
          <nav className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center gap-3 px-4 py-3 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-zinc-900 border-zinc-800 text-emerald-400 font-extrabold shadow-sm'
                  : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40'
              }`}
            >
              <LayoutDashboard className="h-4.5 w-4.5 shrink-0" />
              <span>Dashboard Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('ledger')}
              className={`w-full flex items-center gap-3 px-4 py-3 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                activeTab === 'ledger'
                  ? 'bg-zinc-900 border-zinc-800 text-emerald-400 font-extrabold shadow-sm'
                  : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40'
              }`}
            >
              <History className="h-4.5 w-4.5 shrink-0" />
              <span>Ledger & Logs</span>
            </button>

            <button
              onClick={() => setActiveTab('configure')}
              className={`w-full flex items-center gap-3 px-4 py-3 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                activeTab === 'configure'
                  ? 'bg-zinc-900 border-zinc-800 text-emerald-400 font-extrabold shadow-sm'
                  : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40'
              }`}
            >
              <Sliders className="h-4.5 w-4.5 shrink-0" />
              <span>Configure Baselines</span>
            </button>
          </nav>
        </div>

        {/* Sync/Audit Block */}
        <div className="border-t border-zinc-800/80 pt-5 space-y-4">
          {typeof window !== 'undefined' && 'Notification' in window && notifPermission === 'default' && (
            <button
              onClick={requestNotifPermission}
              className="w-full flex items-center justify-center gap-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 px-3 py-2 rounded-xl text-[10px] font-bold cursor-pointer animate-pulse transition-all"
            >
              <span>Enable Habits Reminder</span>
            </button>
          )}

          <div className="text-[10px] font-mono space-y-1 my-1">
            <span className="text-zinc-500 font-bold block uppercase tracking-wider text-[8px]">Sync Target Status</span>
            <div className="text-zinc-300 truncate max-w-[190px] font-semibold">{currentUser?.email || "Guest Trial Account"}</div>
            <div className="text-emerald-400 flex items-center gap-1 text-[9px]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Client synced with backend
            </div>
          </div>

          {currentUser ? (
            <button
              onClick={handleSignOut}
              id="auth-logout-btn"
              className="w-full flex items-center justify-center gap-2 py-2 border border-zinc-805 bg-transparent hover:bg-rose-500/10 hover:border-rose-500/20 text-zinc-400 hover:text-rose-450 rounded-xl transition-all text-xs font-bold cursor-pointer active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Disconnect Client</span>
            </button>
          ) : (
            <button
              onClick={handleAuthTrigger}
              id="auth-login-btn"
              className="w-full flex items-center justify-center gap-2 py-2 bg-emerald-500 text-slate-950 rounded-xl font-bold text-xs hover:bg-emerald-600 transition-all cursor-pointer active:scale-95"
            >
              <span>Connect Sync Account</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Sticky Top Header Banner */}
      <header className="md:hidden flex items-center justify-between border-b border-zinc-900 bg-zinc-950/80 backdrop-blur-md p-4 sticky top-0 z-30 w-full">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
            <Wallet className="h-4.5 w-4.5" />
          </div>
          <h1 className="font-display text-sm font-black text-white">SakuRM</h1>
        </div>
        <div className="flex items-center gap-2">
          {typeof window !== 'undefined' && 'Notification' in window && notifPermission === 'default' && (
            <button
              onClick={requestNotifPermission}
              className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 px-2 py-1 rounded-md text-[9px] font-bold cursor-pointer transition-all shrink-0"
            >
              Alerts
            </button>
          )}
          <span className="text-[9px] font-mono bg-zinc-900 text-zinc-400 px-2.5 py-1 rounded-full border border-zinc-800">
            {currentUser?.email ? 'Synced' : 'Sandbox'}
          </span>
        </div>
      </header>

      {/* Main Container Content */}
      <main className="flex-1 w-full max-w-lg md:max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-6">
        
        {/* Render Tab Segment: Dashboard Overview */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fade-in">
            {/* Info Box explaining the pool architecture */}
            <div className="flex gap-2.5 items-start rounded-2xl bg-amber-500/5 border border-amber-500/15 p-4 text-xs text-amber-500/90 leading-relaxed shadow-sm">
              <Info className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-amber-400 font-display">Fluid Budget Targets</p>
                <p className="mt-0.5 text-zinc-300">
                  Managing a fluid monthly pool of <strong className="text-zinc-100 font-mono">RM{getTotalMonthlyBudget(budgetConfig)}</strong> divided into <strong>Food</strong> (RM{budgetConfig.food_base}/mo), <strong>Cigarettes</strong> (RM{budgetConfig.cigs_base}/mo), and <strong>Fun</strong> (RM{budgetConfig.fun_base}/mo).
                </p>
                <div className="mt-2.5 text-left flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowForcedRouterModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-[9px] font-extrabold shadow-sm transition-all cursor-pointer"
                  >
                    ⚡ Test Surplus Router Modal
                  </button>
                  {currentBudget.hasRoutedSurplus && (
                    <span className="text-[9px] font-semibold text-emerald-400">
                      ✓ Surplus routed successfully!
                    </span>
                  )}
                </div>
              </div>
            </div>

            <DashboardView 
              expenses={expenses} 
              currentBudget={currentBudget} 
              budgetConfig={budgetConfig} 
              onAddExpense={handleAddExpense} 
              uid={currentUser ? currentUser.uid : 'simulated-guest-uid'} 
              pendingClaims={pendingClaims}
              onRefreshPendingClaims={refreshPendingClaims}
              onUpdateBudget={handleUpdateBudget}
            />
          </div>
        )}

        {/* Render Tab Segment: Ledger & Logs */}
        {activeTab === 'ledger' && (
          <div className="space-y-6 animate-fade-in">
            {/* Thumb-First Quick Logger Component */}
            <QuickLogForm 
              onAddExpense={handleAddExpense} 
              expenses={expenses} 
              onOpenWithdrawal={() => setIsWithdrawalOpen(true)} 
              currentBudget={currentBudget} 
              budgetConfig={budgetConfig} 
              uid={currentUser ? currentUser.uid : 'simulated-guest-uid'}
              onRefreshPendingClaims={refreshPendingClaims}
            />

            {/* Recent Activity Stream Stream */}
            <RecentActivity expenses={expenses} onDeleteExpense={handleDeleteExpense} />

            {/* Expenses List section */}
            <ExpenseList expenses={expenses} onDeleteExpense={handleDeleteExpense} budgetConfig={budgetConfig} />
          </div>
        )}

        {/* Render Tab Segment: Configure Baselines */}
        {activeTab === 'configure' && (
          <div className="space-y-6 animate-fade-in">
            <BudgetConfigPanel config={budgetConfig} onSave={handleSaveBudgetConfig} />
          </div>
        )}
      </main>

      {/* Mobile Fixed Base Tab Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 border-t border-zinc-900 backdrop-blur-md px-6 py-2.5 flex justify-around shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center gap-1 p-1 w-14 transition-all cursor-pointer ${
            activeTab === 'dashboard' ? 'text-emerald-400 font-extrabold scale-102' : 'text-zinc-500'
          }`}
        >
          <LayoutDashboard className="h-4.8 w-4.8" />
          <span className="text-[9px] font-bold tracking-tight">Home</span>
        </button>

        <button
          onClick={() => setActiveTab('ledger')}
          className={`flex flex-col items-center gap-1 p-1 w-14 transition-all cursor-pointer ${
            activeTab === 'ledger' ? 'text-emerald-400 font-extrabold scale-102' : 'text-zinc-500'
          }`}
        >
          <History className="h-4.8 w-4.8" />
          <span className="text-[9px] font-bold tracking-tight">Ledger</span>
        </button>

        <button
          onClick={() => setActiveTab('configure')}
          className={`flex flex-col items-center gap-1 p-1 w-14 transition-all cursor-pointer ${
            activeTab === 'configure' ? 'text-emerald-400 font-extrabold scale-102' : 'text-zinc-500'
          }`}
        >
          <Sliders className="h-4.8 w-4.8" />
          <span className="text-[9px] font-bold tracking-tight">Set</span>
        </button>

        {currentUser ? (
          <button
            onClick={handleSignOut}
            className="flex flex-col items-center gap-1 p-1 w-14 text-zinc-500 hover:text-rose-400 transition-all cursor-pointer"
          >
            <LogOut className="h-4.8 w-4.8" />
            <span className="text-[9px] font-bold tracking-tight">Out</span>
          </button>
        ) : (
          <button
            onClick={handleAuthTrigger}
            className="flex flex-col items-center gap-1 p-1 w-14 text-zinc-500 hover:text-emerald-400 transition-all cursor-pointer"
          >
            <LogOut className="h-4.8 w-4.8 rotate-180" />
            <span className="text-[9px] font-bold tracking-tight">In</span>
          </button>
        )}
      </nav>

      {/* Floating Activated Add Spend Button */}
      <ExpenseForm onAddExpense={handleAddExpense} currentBudget={currentBudget} expenses={expenses} budgetConfig={budgetConfig} />

      {/* Withdrawal Logger Overlay Modal */}
      <WithdrawalModal
        isOpen={isWithdrawalOpen}
        onClose={() => setIsWithdrawalOpen(false)}
        onAddWithdrawal={handleAddExpense}
      />

      {/* Auth Portal Layout (Converted to full Dark Terminal overlay style) */}
      {isAuthOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl bg-zinc-900 p-6 shadow-2xl border border-zinc-800">
            <h2 className="font-display text-base font-bold text-zinc-100 mb-4 text-center">
              {isSupabaseConfigured 
                ? (authMode === 'signin' ? 'Sync SakuRM Account' : 'Register Sync Account')
                : 'Simulate Local Sandbox User'}
            </h2>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {/* Google Connection Provider */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                id="google-login-btn"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 text-xs font-bold text-zinc-300 hover:bg-zinc-900 transition-all cursor-pointer"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12.24 10.285V14.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.86-3.577-7.86-8s3.53-8 7.86-8c2.46 0 4.105 1.025 5.047 1.926l3.257-3.133C18.455 1.91 15.65 1 12.24 1 6.056 1 1.054 6.03 1.054 12.2s5.002 11.2 11.186 11.2c6.458 0 10.766-4.537 10.766-10.96 0-.738-.078-1.3-.176-1.854H12.24z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-2">
                <div className="h-px w-full bg-zinc-850" />
                <span className="text-[9px] uppercase font-bold text-zinc-500 font-mono tracking-wider">or email secret</span>
                <div className="h-px w-full bg-zinc-850" />
              </div>

              {authError && (
                <div className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-450 border border-rose-500/20 font-medium font-mono">
                  {authError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 tracking-wider">Email Address</label>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 focus:border-emerald-500 text-zinc-100 transition-all py-2.5 px-3 text-xs outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-mono font-bold uppercase text-zinc-500 tracking-wider">Secret Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 focus:border-emerald-500 text-zinc-100 transition-all py-2.5 px-3 text-xs outline-none"
                />
              </div>

              <button
                type="submit"
                id="auth-submit-btn"
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-600 transition-all cursor-pointer active:scale-95"
              >
                {authMode === 'signin' ? 'Verify Secret Credentials' : 'Create Credentials'}
              </button>

              <div className="flex items-center justify-between pt-1 font-mono text-[9px]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                    setAuthError('');
                  }}
                  className="font-semibold text-zinc-400 hover:text-zinc-200"
                >
                  {authMode === 'signin' ? "Need account? Sign Up" : "Have credentials? Sign In"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAuthOpen(false);
                    setAuthError('');
                  }}
                  className="text-zinc-500 hover:text-zinc-300"
                >
                  Dismiss
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Month-End Surplus automatic or test modals */}
      {currentBudget.hasRoutedSurplus === false && currentBudget.surplusAmount !== undefined && currentBudget.surplusAmount > 0 ? (
        <SurplusRouterModal
          uid={currentUser ? currentUser.uid : 'simulated-guest-uid'}
          monthId={`${new Date().getFullYear()}-${(new Date().getMonth() + 1).toString().padStart(2, '0')}`}
          surplusAmount={currentBudget.surplusAmount}
          currentBudget={currentBudget}
          budgetConfig={budgetConfig}
          onRoutingComplete={(updatedBudget) => {
            setCurrentBudget(updatedBudget);
          }}
          onClose={() => {
            setCurrentBudget(prev => ({ ...prev, hasRoutedSurplus: true }));
          }}
        />
      ) : showForcedRouterModal ? (
        <SurplusRouterModal
          uid={currentUser ? currentUser.uid : 'simulated-guest-uid'}
          monthId={`${new Date().getFullYear()}-${(new Date().getMonth() + 1).toString().padStart(2, '0')}`}
          surplusAmount={145.50}
          currentBudget={currentBudget}
          budgetConfig={budgetConfig}
          onRoutingComplete={(updatedBudget) => {
            setCurrentBudget(updatedBudget);
            setShowForcedRouterModal(false);
          }}
          onClose={() => setShowForcedRouterModal(false)}
          isForcedTest={true}
        />
      ) : null}
    </div>
  );
}
