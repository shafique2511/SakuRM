import React, { useState, useEffect } from 'react';
import { Flame, Wallet, LogIn, LogOut, CheckCircle2, Bell } from 'lucide-react';

interface HeaderProps {
  isFirebase: boolean;
  currentUser: { email: string | null } | null;
  onLogIn: () => void;
  onLogOut: () => void;
}

export default function Header({ isFirebase, currentUser, onLogIn, onLogOut }: HeaderProps) {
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

  return (
    <header className="border-b border-slate-100 bg-white/80 backdrop-blur-md sticky top-0 z-40 transition-colors">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-between px-4">
        {/* Branding */}
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <Wallet className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold tracking-tight text-slate-800">
              SakuRM
            </h1>
            <p className="text-[10px] font-mono text-slate-400">Monthly budget pool</p>
          </div>
        </div>

        {/* Auth / Sync Status / Notification Activator */}
        <div className="flex items-center gap-2">
          {typeof window !== 'undefined' && 'Notification' in window && notifPermission === 'default' && (
            <button
              onClick={requestNotifPermission}
              title="Enable Daily 9:30 PM Ledger Habit Reminders"
              className="flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-650 px-2 py-1 rounded-md text-[10px] font-bold border border-indigo-100/50 cursor-pointer animate-pulse"
            >
              <Bell className="h-2.8 w-2.8 text-indigo-500" />
              <span>Enable Alerts</span>
            </button>
          )}

          {isFirebase ? (
            currentUser ? (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex flex-col items-end">
                  <span className="text-xs font-medium text-slate-700 max-w-[100px] truncate">
                    {currentUser.email}
                  </span>
                  <span className="text-[9px] font-mono text-green-500 flex items-center gap-0.5">
                    <CheckCircle2 className="h-2.5 w-2.5" /> Client synced
                  </span>
                </div>
                <button
                  onClick={onLogOut}
                  title="Sign Out"
                  id="auth-logout-btn"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={onLogIn}
                id="auth-login-btn"
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors shadow-sm"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sync</span>
              </button>
            )
          ) : (
            <div className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-mono leading-none text-slate-500 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
              Sandbox mode
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
