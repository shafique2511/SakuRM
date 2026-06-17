import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Landmark, ArrowDownLeft, X, Utensils, Flame, Sparkles, Loader2, CheckCircle2, Receipt, Car } from 'lucide-react';
import { ExpenseCategory } from '../types';

interface WithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddWithdrawal: (data: { amount: number; category: ExpenseCategory | string; notes: string; createdAt: Date; type: 'withdrawal' | 'atm_withdrawal' }) => Promise<void>;
}

export const WithdrawalModal: React.FC<WithdrawalModalProps> = ({
  isOpen,
  onClose,
  onAddWithdrawal
}) => {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withdrawalType, setWithdrawalType] = useState<'withdrawal' | 'atm_withdrawal'>('withdrawal');
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid amount.');
      return;
    }

    if (withdrawalType === 'atm_withdrawal') {
      // Must ignore category constraints as this is just a wallet transfer
    } else if (!category) {
      setError('Please select a source pool.');
      return;
    }

    setIsSubmitting(true);
    try {
      const resolvedReason = notes.trim() || (withdrawalType === 'atm_withdrawal' ? 'ATM Cash Withdrawal' : `External Vault Transfer`);
      
      await onAddWithdrawal({
        amount: parsedAmount,
        category: withdrawalType === 'atm_withdrawal' ? 'transfer' : category, // We use 'transfer' for ATM swaps
        notes: resolvedReason,
        createdAt: new Date(),
        type: withdrawalType,
      });

      // Show success briefly, then close
      setSuccess(true);
      setAmount('');
      setNotes('');
      
      if ('vibrate' in navigator) {
        navigator.vibrate([40, 30, 40]);
      }

      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);

    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to record withdrawal transaction.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div id="withdrawal-modal-root" className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          id="withdrawal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        />

        {/* Modal Panel */}
        <motion.div
          id="withdrawal-modal-sheet"
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 20 }}
          transition={{ type: 'spring', duration: 0.4 }}
          className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 z-10 p-6 sm:p-7"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-red-50 rounded-2xl text-red-650 block shadow-3xs">
              <Landmark className="h-6 w-6" />
            </span>
            <div>
              <span className="text-[10px] font-bold text-red-600 tracking-wider uppercase bg-red-50 px-2 py-0.5 rounded-full inline-block">
                Manual Bank Sync Log
              </span>
              <h3 className="text-lg font-display font-black text-slate-800 tracking-tight mt-0.5">
                Log External Vault Transfer
              </h3>
            </div>
          </div>

          <p className="mt-3 text-slate-500 text-xs leading-relaxed">
            Record manual withdrawals or money shifted out to savings mid-month. 
            This will subtract the amount from your remaining fluid weekly/monthly safe-to-spend targets.
          </p>

          {/* Success state */}
          {success ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-6 p-6 rounded-2xl bg-emerald-50 border border-emerald-100 flex flex-col items-center text-center space-y-2.5"
            >
              <CheckCircle2 className="h-10 w-10 text-emerald-600" />
              <div>
                <p className="text-sm font-bold text-slate-800">Transfer Logged Successfully!</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Fluid budget has been updated instantly.</p>
              </div>
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} id="withdrawal-log-form" className="mt-5 space-y-4">
              {error && (
                <div className="rounded-xl bg-red-50 border border-red-100 p-3 text-xs text-red-600 font-medium">
                  ⚠️ {error}
                </div>
              )}

              {/* 1. Transaction Type Toggle */}
              <div className="flex p-0.5 mb-2 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setWithdrawalType('withdrawal')}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    withdrawalType === 'withdrawal'
                      ? 'bg-white text-slate-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Vault Transfer
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawalType('atm_withdrawal')}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    withdrawalType === 'atm_withdrawal'
                      ? 'bg-white text-slate-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  ATM Cash Switch
                </button>
              </div>

              {/* 1.5 Category selector */}
              {withdrawalType === 'withdrawal' && (
              <div className="space-y-1.5 animate-in fade-in duration-200">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 block">
                  Withdraw From Source Pool
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {/* Food */}
                  <button
                    type="button"
                    onClick={() => setCategory('food')}
                    className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all outline-hidden ${
                      category === 'food'
                        ? 'border-amber-500 bg-amber-500/10 text-amber-800 font-bold scale-[1.02]'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Utensils className={`h-4 w-4 ${category === 'food' ? 'text-amber-500' : 'text-slate-400'}`} />
                    <span className="text-[11px]">Food</span>
                  </button>

                  {/* Cigarettes */}
                  <button
                    type="button"
                    onClick={() => setCategory('cigarettes')}
                    className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all outline-hidden ${
                      category === 'cigarettes'
                        ? 'border-red-550 bg-red-500/10 text-red-800 font-bold scale-[1.02]'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Flame className={`h-4 w-4 ${category === 'cigarettes' ? 'text-red-500' : 'text-slate-400'}`} />
                    <span className="text-[11px]">Smokes</span>
                  </button>

                  {/* Fun */}
                  <button
                    type="button"
                    onClick={() => setCategory('fun')}
                    className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all outline-hidden ${
                      category === 'fun'
                        ? 'border-sky-500 bg-sky-500/10 text-sky-800 font-bold scale-[1.02]'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Sparkles className={`h-4 w-4 ${category === 'fun' ? 'text-sky-550' : 'text-slate-400'}`} />
                    <span className="text-[11px]">Fun</span>
                  </button>

                  {/* Bills */}
                  <button
                    type="button"
                    onClick={() => setCategory('bills')}
                    className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all outline-hidden ${
                      category === 'bills'
                        ? 'border-violet-500 bg-violet-500/10 text-violet-800 font-bold scale-[1.02]'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Receipt className={`h-4 w-4 ${category === 'bills' ? 'text-violet-500' : 'text-slate-400'}`} />
                    <span className="text-[11px]">Bills</span>
                  </button>

                  {/* Petrol */}
                  <button
                    type="button"
                    onClick={() => setCategory('petrol')}
                    className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all outline-hidden ${
                      category === 'petrol'
                        ? 'border-cyan-500 bg-cyan-500/10 text-cyan-800 font-bold scale-[1.02]'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Car className={`h-4 w-4 ${category === 'petrol' ? 'text-cyan-500' : 'text-slate-400'}`} />
                    <span className="text-[11px]">Petrol</span>
                  </button>
                </div>
              </div>
              )}

              {/* 2. Amount Input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                  Withdrawal Amount (RM)
                </label>
                <div className="relative flex items-center rounded-xl border border-slate-200 overflow-hidden bg-slate-50 focus-within:border-slate-400 focus-within:bg-white transition-all">
                  <span className="pl-3.5 text-sm font-bold font-mono text-slate-400 select-none">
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
                    className="w-full bg-transparent py-3 pl-1.5 pr-4 text-base font-bold font-mono text-slate-800 outline-hidden"
                  />
                </div>
              </div>

              {/* 3. Reason text Input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                  Reason / Description <span className="text-slate-450 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shifting leftover to Maybank Savings Vault"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 px-3.5 text-xs text-slate-800 outline-hidden focus:border-slate-400 focus:bg-white transition-all placeholder-slate-400"
                />
              </div>

              {/* Form submit footer */}
              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 bg-slate-150 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Logging...</span>
                    </>
                  ) : (
                    <>
                      <ArrowDownLeft className="h-4 w-4" />
                      <span>Log Withdrawal</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
