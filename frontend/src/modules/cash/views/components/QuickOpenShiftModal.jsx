// frontend/src/modules/cash/views/components/QuickOpenShiftModal.jsx
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Wallet, LockOpen, Loader2, X, AlertCircle, Banknote } from 'lucide-react';
import client from '../../../../api/client';
import toast from 'react-hot-toast';

const QUICK_AMOUNTS = [0, 200, 500, 1000];

export const QuickOpenShiftModal = ({
  isOpen,
  onClose,
  onSuccess,
  promptMessage = '',
  isFromPaymentBlock = false,
  user,
}) => {
  const [openingAmount, setOpeningAmount] = useState('');
  const [openingNotes, setOpeningNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setOpeningAmount('');
      setOpeningNotes('');
      setSubmitting(false);
    }
  }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsed = openingAmount === '' ? 0 : Number(openingAmount);
    if (Number.isNaN(parsed) || parsed < 0) {
      toast.error('Ingresa un fondo inicial válido ($0.00 o mayor).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await client.post('/cash/shifts/open', {
        openingAmount: Number(parsed.toFixed(2)),
        openingNotes: openingNotes.trim() || undefined,
      });

      const openedShift = res.data?.shift;
      toast.success(`Turno ${openedShift?.folio || ''} abierto. ¡Listo para cobrar!`);
      if (onSuccess) onSuccess(openedShift);
    } catch (error) {
      if (error.response?.data?.code === 'SHIFT_ALREADY_OPEN') {
        const existingShift = error.response?.data?.shift;
        toast('Otro dispositivo acaba de abrir el turno. Continuando...', { icon: '✅' });
        if (onSuccess) onSuccess(existingShift);
        return;
      }
      toast.error(error.response?.data?.message || 'Error al abrir el turno de caja.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="w-full max-w-md bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/20">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 lya:bg-lya-primary/15 text-emerald-600 dark:text-emerald-400 lya:text-lya-primary flex items-center justify-center shrink-0">
                  <LockOpen size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text leading-tight">
                    Abrir Turno de Caja
                  </h3>
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5">
                    Titular: {user?.fullName || user?.username || 'Cajero'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => !submitting && onClose?.()}
                disabled={submitting}
                className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 md:hover:text-gray-800 dark:md:hover:text-white transition-colors disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {isFromPaymentBlock && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 lya:bg-amber-50 border border-amber-200 dark:border-amber-800/50 flex items-start gap-2.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-500" />
                  <span>
                    {promptMessage ||
                      'La caja está cerrada. Abre turno con tu fondo inicial y tu cobro continuará automáticamente sin perder nada.'}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-2 ml-1">
                  Fondo Inicial en Cajón (Efectivo MXN)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-emerald-600 dark:text-emerald-400 lya:text-lya-primary">
                    <Banknote size={22} />
                  </div>
                  <input
                    type="number"
                    step="0.50"
                    min="0"
                    inputMode="decimal"
                    autoFocus
                    placeholder="0.00"
                    value={openingAmount}
                    onChange={(e) => setOpeningAmount(e.target.value)}
                    className="w-full pl-12 pr-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text focus:outline-none focus:ring-2 focus:ring-emerald-500/40 lya:focus:ring-lya-primary/40 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>

                {/* Botones rápidos de fondo */}
                <div className="grid grid-cols-4 gap-2 mt-2.5">
                  {QUICK_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setOpeningAmount(String(amt))}
                      className={`py-2 rounded-xl text-xs font-black border transition-all ${
                        Number(openingAmount) === amt && openingAmount !== ''
                          ? 'bg-emerald-500 text-white border-emerald-500 lya:bg-lya-primary lya:border-lya-primary shadow-sm'
                          : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text border-gray-200 dark:border-gray-700 lya:border-lya-border/30 md:hover:bg-gray-100 dark:md:hover:bg-gray-700'
                      }`}
                    >
                      ${amt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-1.5 ml-1">
                  Observación de apertura (opcional)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  placeholder="Ej. Cambio en monedas de $10 y billetes de $50"
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-sm font-medium text-gray-800 dark:text-white lya:text-lya-text focus:outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-primary/30"
                />
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => !submitting && onClose?.()}
                  disabled={submitting}
                  className="flex-1 py-3.5 rounded-2xl font-bold text-sm bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:bg-gray-200 dark:md:hover:bg-gray-700 transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <motion.button
                  whileTap={!submitting ? { scale: 0.97 } : {}}
                  type="submit"
                  disabled={submitting}
                  className="flex-[1.5] py-3.5 px-4 rounded-2xl font-black text-sm text-white bg-emerald-600 md:hover:bg-emerald-700 lya:bg-lya-primary lya:md:hover:opacity-90 shadow-lg shadow-emerald-600/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Abriendo...
                    </>
                  ) : (
                    <>
                      <Wallet size={18} />
                      {isFromPaymentBlock ? 'Abrir y Continuar' : 'Abrir Turno'}
                    </>
                  )}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};