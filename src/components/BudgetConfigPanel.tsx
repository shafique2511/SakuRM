import React, { useState } from 'react';
import { BudgetConfig, DEFAULT_BUDGET_CONFIG } from '../types';
import { Settings, Save } from 'lucide-react';

interface BudgetConfigPanelProps {
  config: BudgetConfig;
  onSave: (newConfig: BudgetConfig) => Promise<void>;
}

export default function BudgetConfigPanel({ config, onSave }: BudgetConfigPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState<BudgetConfig>(config);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    await onSave(formData);
    setIsSaving(false);
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-700 transition-colors py-2"
      >
        <Settings className="h-3 w-3" />
        Manage Base Budgets
      </button>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm mb-6 animate-in slide-in-from-top-2 fade-in">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
          <Settings className="h-4 w-4 text-slate-400" />
          Adjust Base Allowances
        </h3>
        <button
          onClick={() => {
            setFormData(config);
            setIsOpen(false);
          }}
          className="text-[10px] font-bold text-slate-400 hover:text-slate-600 uppercase"
        >
          Cancel
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-amber-500 mb-1">Food Base (RM)</label>
            <input
              type="number"
              min="0"
              required
              value={formData.food_base}
              onChange={(e) => setFormData({ ...formData, food_base: Number(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-700 focus:border-slate-400 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-red-500 mb-1">Cigs Base (RM)</label>
            <input
              type="number"
              min="0"
              required
              value={formData.cigs_base}
              onChange={(e) => setFormData({ ...formData, cigs_base: Number(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-700 focus:border-slate-400 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-blue-500 mb-1">Fun Base (RM)</label>
            <input
              type="number"
              min="0"
              required
              value={formData.fun_base}
              onChange={(e) => setFormData({ ...formData, fun_base: Number(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-700 focus:border-slate-400 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-violet-500 mb-1">Bills Base (RM)</label>
            <input
              type="number"
              min="0"
              required
              value={formData.bills_base}
              onChange={(e) => setFormData({ ...formData, bills_base: Number(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-700 focus:border-slate-400 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-cyan-600 mb-1">Petrol Base (RM)</label>
            <input
              type="number"
              min="0"
              required
              value={formData.petrol_base ?? 200}
              onChange={(e) => setFormData({ ...formData, petrol_base: Number(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-700 focus:border-slate-400 outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-2.5 text-xs font-bold transition-colors disabled:opacity-50"
        >
          {isSaving ? (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Configuration
        </button>
      </form>
    </div>
  );
}
