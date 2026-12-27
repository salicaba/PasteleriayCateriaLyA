// frontend/src/modules/reports/views/components/SaveReportModal.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Archive, Calendar, FileText, Loader2, Lock } from 'lucide-react';
import { formatReportMoney } from '../../utils/reportExports';

export const SaveReportModal = ({
  isOpen,
  defaultTitle = '',
  periodLabel = '',
  kpis = {},
  saving = false,
  onConfirm,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      setTitle(defaultTitle || `Cierre ${periodLabel}`);
      setNotes('');
    }
  }, [isOpen, defaultTitle, periodLabel]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;
    onConfirm({ title: cleanTitle, notes: notes.trim() });
  };

  if (typeof document === 'undefined') return null;

  const netProfit = Number(kpis.netProfit || 0);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[140] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="w-full max-w-lg bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.25rem] shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-500/20 lya:bg-lya-primary/15 text-amber-700 dark:text-amber-400 lya:text-lya-primary flex items-center justify-center shrink-0">
                  <Archive size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
                    Archivar Reporte Financiero
                  </h3>
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 flex items-center gap-1 mt-0.5">
                    <Lock size={11} /> Guarda una foto inmutable en el historial
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 md:hover:text-gray-900 dark:md:hover:text-white transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Vista previa del periodo y KPIs */}
              <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-500 dark:text-gray-400 inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-orange-500 lya:text-lya-primary" />
                    Periodo a archivar:
                  </span>
                  <span className="font-black text-gray-900 dark:text-white lya:text-lya-text">
                    {periodLabel}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200/70 dark:border-gray-800 lya:border-lya-border/20 text-center">
                  <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-xl p-2 border border-gray-100 dark:border-gray-800">
                    <p className="text-[9px] font-black uppercase text-gray-400">Ingresos</p>
                    <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                      {formatReportMoney(kpis.totalIncome)}
                    </p>
                  </div>
                  <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-xl p-2 border border-gray-100 dark:border-gray-800">
                    <p className="text-[9px] font-black uppercase text-gray-400">Gastos + Merm.</p>
                    <p className="text-xs font-black text-red-600 dark:text-red-400 tabular-nums mt-0.5">
                      {formatReportMoney((Number(kpis.totalOpex) || 0) + (Number(kpis.totalMermas) || 0))}
                    </p>
                  </div>
                  <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-xl p-2 border border-gray-100 dark:border-gray-800">
                    <p className="text-[9px] font-black uppercase text-gray-400">Utilidad Neta</p>
                    <p
                      className={`text-xs font-black tabular-nums mt-0.5 ${
                        netProfit >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatReportMoney(netProfit)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Nombre del reporte */}
              <div>
                <label
                  htmlFor="saved-report-title"
                  className="block text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/70 mb-1.5"
                >
                  Nombre del Reporte *
                </label>
                <input
                  id="saved-report-title"
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Cierre Diciembre 2026 · Temporada Roscas"
                  className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-sm font-bold text-gray-900 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-orange-500/30 lya:focus:ring-lya-primary/30"
                />
              </div>

              {/* Notas opcionales */}
              <div>
                <label
                  htmlFor="saved-report-notes"
                  className="block text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/70 mb-1.5 flex items-center gap-1.5"
                >
                  <FileText size={12} /> Notas o comentarios (opcional)
                </label>
                <textarea
                  id="saved-report-notes"
                  rows={3}
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Mes de ventas altas por posadas; incluye compra extraordinaria de harina..."
                  className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-xs font-medium text-gray-800 dark:text-gray-200 lya:text-lya-text outline-none focus:ring-2 focus:ring-orange-500/30 lya:focus:ring-lya-primary/30 resize-none"
                />
              </div>

              {/* Acciones */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:bg-gray-200 dark:md:hover:bg-gray-700 transition-colors"
                >
                  Cancelar
                </button>
                <motion.button
                  whileTap={!saving ? { scale: 0.97 } : {}}
                  type="submit"
                  disabled={saving || !title.trim()}
                  className="px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary lya:md:hover:opacity-90 text-white shadow-md flex items-center gap-2 disabled:opacity-60"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Archive size={15} />}
                  {saving ? 'Archivando...' : 'Guardar Cierre'}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};