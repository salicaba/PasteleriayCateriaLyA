// frontend/src/modules/cash/views/components/BlindCloseShiftModal.jsx
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Banknote,
  Coins,
  Minus,
  Plus,
  ShieldAlert,
  Lock,
  Loader2,
  X,
  RotateCcw,
  EyeOff,
  PauseCircle,
  Check,
  Undo2,
} from 'lucide-react';
import {
  MXN_DENOMINATIONS,
  toCents,
  fromCents,
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
} from '../../utils/shiftFormatters';

const buildEmptyCounts = () =>
  Object.fromEntries(MXN_DENOMINATIONS.map((d) => [String(d.value), '']));

const buildCountsFromShift = (shift) => {
  const base = buildEmptyCounts();
  if (Array.isArray(shift?.draftDenominations)) {
    shift.draftDenominations.forEach((entry) => {
      const denomKey = String(Number(entry?.denom));
      const qty = parseInt(entry?.count, 10) || 0;
      if (denomKey in base && qty > 0) {
        base[denomKey] = String(qty);
      }
    });
  }
  return base;
};

export const BlindCloseShiftModal = ({
  isOpen,
  shift,
  submitting = false,
  savingDraft = false,
  cancelling = false,
  onPause,
  onSaveDraft,
  onCancelClose,
  onConfirmClose,
}) => {
  const [counts, setCounts] = useState(buildEmptyCounts);
  const [closingNotes, setClosingNotes] = useState('');
  const [showFinalConfirm, setShowFinalConfirm] = useState(false);
  const [draftStatus, setDraftStatus] = useState('idle'); // 'idle' | 'saving' | 'saved'

  const initializedShiftIdRef = useRef(null);
  const isDirtyRef = useRef(false);
  const autoSaveTimerRef = useRef(null);

  const isBusy = submitting || savingDraft || cancelling;

  const clearAutoSaveTimer = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  // Hidrata borrador una sola vez al abrir cada turno (no sobreescribe mientras teclean)
  useEffect(() => {
    if (!isOpen) {
      clearAutoSaveTimer();
      initializedShiftIdRef.current = null;
      isDirtyRef.current = false;
      setShowFinalConfirm(false);
      setDraftStatus('idle');
      return;
    }

    if (shift?.id && initializedShiftIdRef.current !== shift.id) {
      initializedShiftIdRef.current = shift.id;
      isDirtyRef.current = false;
      setCounts(buildCountsFromShift(shift));
      setClosingNotes(shift.draftClosingNotes || '');
      setShowFinalConfirm(false);
      setDraftStatus(shift.hasDraftCount ? 'saved' : 'idle');
    }
  }, [isOpen, shift, clearAutoSaveTimer]);

  useEffect(() => () => clearAutoSaveTimer(), [clearAutoSaveTimer]);

  const bills = useMemo(() => MXN_DENOMINATIONS.filter((d) => d.type === 'BILL'), []);
  const coins = useMemo(() => MXN_DENOMINATIONS.filter((d) => d.type === 'COIN'), []);

  const totals = useMemo(() => {
    let billsCents = 0;
    let coinsCents = 0;
    let totalPieces = 0;

    const payload = MXN_DENOMINATIONS.map((d) => {
      const raw = counts[String(d.value)];
      const qty = Math.max(0, parseInt(raw, 10) || 0);
      const subCents = toCents(d.value) * qty;
      totalPieces += qty;
      if (d.type === 'BILL') billsCents += subCents;
      else coinsCents += subCents;

      return { denom: d.value, count: qty, subtotal: fromCents(subCents) };
    });

    return {
      billsTotal: fromCents(billsCents),
      coinsTotal: fromCents(coinsCents),
      grandTotal: fromCents(billsCents + coinsCents),
      totalPieces,
      payload,
    };
  }, [counts]);

  const buildDraftPayload = useCallback(
    () => ({
      denominations: totals.payload.map(({ denom, count }) => ({ denom, count })),
      closingNotes,
    }),
    [totals.payload, closingNotes]
  );

  // Autoguardado silencioso en BD (debounce 1.2s)
  useEffect(() => {
    if (!isOpen || !shift?.id || !onSaveDraft || !isDirtyRef.current || submitting || cancelling) {
      return;
    }

    clearAutoSaveTimer();
    setDraftStatus('saving');

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        const saved = await onSaveDraft(shift.id, buildDraftPayload(), { silent: true });
        if (saved) {
          isDirtyRef.current = false;
          setDraftStatus('saved');
        } else {
          setDraftStatus('idle');
        }
      } catch {
        setDraftStatus('idle');
      }
    }, 1200);

    return clearAutoSaveTimer;
  }, [
    isOpen,
    shift?.id,
    counts,
    closingNotes,
    onSaveDraft,
    submitting,
    cancelling,
    buildDraftPayload,
    clearAutoSaveTimer,
  ]);

  const handleCountChange = (denomValue, rawVal) => {
    if (isBusy) return;
    isDirtyRef.current = true;
    if (rawVal === '') {
      setCounts((prev) => ({ ...prev, [String(denomValue)]: '' }));
      return;
    }
    const digitsOnly = String(rawVal).replace(/\D/g, '').slice(0, 4);
    setCounts((prev) => ({ ...prev, [String(denomValue)]: digitsOnly }));
  };

  const stepCount = (denomValue, delta) => {
    if (isBusy) return;
    isDirtyRef.current = true;
    const key = String(denomValue);
    setCounts((prev) => {
      const current = parseInt(prev[key], 10) || 0;
      const next = Math.max(0, Math.min(9999, current + delta));
      return { ...prev, [key]: next === 0 ? '' : String(next) };
    });
  };

  const handleNotesChange = (val) => {
    if (isBusy) return;
    isDirtyRef.current = true;
    setClosingNotes(val);
  };

  const handleResetCounts = () => {
    if (isBusy) return;
    isDirtyRef.current = true;
    setCounts(buildEmptyCounts());
  };

  // Guarda cualquier cambio pendiente y cierra el modal dejando el turno congelado en pausa
  const handlePauseAndClose = async () => {
    if (isBusy) return;
    clearAutoSaveTimer();

    if (shift?.id && onPause) {
      await onPause(shift.id, buildDraftPayload(), { hasUnsavedChanges: isDirtyRef.current });
      isDirtyRef.current = false;
    }
  };

  // Regresa el turno a OPEN (solo permitido cuando nadie ha abierto turno de relevo)
  const handleCancelShiftClose = async () => {
    if (isBusy || !shift?.id || !shift?.canCancelClosing) return;
    clearAutoSaveTimer();
    await onCancelClose?.(shift.id);
  };

  const handleFinalSubmit = async () => {
    if (!shift?.id || isBusy) return;
    clearAutoSaveTimer();
    try {
      await onConfirmClose(shift.id, buildDraftPayload());
      isDirtyRef.current = false;
      setShowFinalConfirm(false);
    } catch {
      // Si falla por red/servidor, mantenemos el conteo para no perder lo capturado
    }
  };

  const renderDenomRow = (d) => {
    const key = String(d.value);
    const qty = parseInt(counts[key], 10) || 0;
    const subtotal = fromCents(toCents(d.value) * qty);
    const hasQty = qty > 0;

    return (
      <div
        key={key}
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border transition-all ${
          hasQty
            ? 'bg-emerald-50/70 dark:bg-emerald-950/25 lya:bg-lya-primary/10 border-emerald-200 dark:border-emerald-800/50 lya:border-lya-primary/30'
            : 'bg-gray-50/80 dark:bg-gray-950/60 lya:bg-lya-bg border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30'
        }`}
      >
        <div className="min-w-[74px]">
          <span className="text-sm font-black text-gray-900 dark:text-white lya:text-lya-text">
            {d.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepCount(d.value, -1)}
            disabled={qty === 0 || isBusy}
            className="w-8 h-8 rounded-xl bg-white dark:bg-gray-800 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 flex items-center justify-center text-gray-600 dark:text-gray-300 lya:text-lya-text disabled:opacity-35 active:scale-95 transition-all"
          >
            <Minus size={14} />
          </button>

          <input
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            placeholder="0"
            value={counts[key]}
            onChange={(e) => handleCountChange(d.value, e.target.value)}
            disabled={isBusy}
            className="w-16 py-1.5 text-center rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-sm font-black text-gray-900 dark:text-white lya:text-lya-text focus:outline-none focus:ring-2 focus:ring-emerald-500/40 lya:focus:ring-lya-primary/40 disabled:opacity-50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />

          <button
            type="button"
            onClick={() => stepCount(d.value, 1)}
            disabled={isBusy}
            className="w-8 h-8 rounded-xl bg-white dark:bg-gray-800 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 flex items-center justify-center text-gray-600 dark:text-gray-300 lya:text-lya-text disabled:opacity-35 active:scale-95 transition-all"
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="min-w-[96px] text-right">
          <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 lya:text-lya-text/50 leading-none mb-0.5">
            {qty} × {d.label}
          </p>
          <p
            className={`text-sm font-black tabular-nums ${
              hasQty
                ? 'text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]'
                : 'text-gray-400 dark:text-gray-600 lya:text-lya-text/40'
            }`}
          >
            {formatMXN(subtotal)}
          </p>
        </div>
      </div>
    );
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && shift && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 18 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="w-full max-w-4xl max-h-[94dvh] bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 flex flex-col overflow-hidden relative"
            >
              {/* Header */}
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/20 flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-500/20 lya:bg-lya-primary/15 text-orange-600 dark:text-orange-400 lya:text-lya-primary flex items-center justify-center shrink-0">
                    <Lock size={24} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
                        Corte de Turno · Arqueo Ciego
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-black uppercase bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text">
                        {shift.folio}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Turno congelado
                      </span>
                      {draftStatus === 'saving' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                          <Loader2 size={10} className="animate-spin" /> Guardando...
                        </span>
                      )}
                      {draftStatus === 'saved' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          <Check size={10} /> Borrador guardado
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 truncate">
                      Abierto por {getUserShortName(shift.opener)} · {formatMexicoDateTime(shift.openedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetCounts}
                    disabled={isBusy || totals.totalPieces === 0}
                    title="Limpiar conteo"
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:bg-gray-200 dark:md:hover:bg-gray-700 disabled:opacity-40 flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw size={14} />
                    <span className="hidden sm:inline">Limpiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePauseAndClose}
                    disabled={isBusy}
                    title="Pausar y guardar borrador (no pierde tu conteo)"
                    className="p-2.5 rounded-full bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 md:hover:text-gray-900 dark:md:hover:text-white transition-colors disabled:opacity-50"
                  >
                    {savingDraft ? <Loader2 size={18} className="animate-spin" /> : <X size={18} />}
                  </button>
                </div>
              </div>

              {/* Banner informativo de Congelado + Relevo + Arqueo Ciego */}
              <div className="px-6 py-3 bg-indigo-50/80 dark:bg-indigo-950/30 lya:bg-lya-bg border-b border-indigo-100 dark:border-indigo-900/40 lya:border-lya-border/20 flex items-center gap-2.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 lya:text-lya-text/80 shrink-0">
                <EyeOff size={16} className="shrink-0 text-indigo-500 lya:text-lya-primary" />
                <span>
                  Este turno ya quedó <b>congelado</b> (ningún cobro nuevo lo afectará) y otro cajero ya puede abrir su relevo. Cuenta tu efectivo incluyendo tu fondo inicial de{' '}
                  <b>{formatMXN(shift.openingAmount)}</b>; puedes <b>pausar</b> en cualquier momento sin perder lo contado.
                </span>
              </div>

              {/* Cuerpo scrollable: Billetes y Monedas */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 flex items-center gap-1.5">
                        <Banknote size={15} className="text-emerald-500 lya:text-lya-primary" />
                        Billetes (MXN)
                      </span>
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]">
                        {formatMXN(totals.billsTotal)}
                      </span>
                    </div>
                    <div className="space-y-2">{bills.map(renderDenomRow)}</div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 flex items-center gap-1.5">
                        <Coins size={15} className="text-amber-500 lya:text-lya-primary" />
                        Monedas (MXN)
                      </span>
                      <span className="text-xs font-black text-amber-600 dark:text-amber-400 lya:text-lya-primary">
                        {formatMXN(totals.coinsTotal)}
                      </span>
                    </div>
                    <div className="space-y-2">{coins.map(renderDenomRow)}</div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-1.5 ml-1">
                    Observaciones del cierre (opcional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    placeholder="Ej. Todo sin novedad, cambio completo para el siguiente turno..."
                    value={closingNotes}
                    onChange={(e) => handleNotesChange(e.target.value)}
                    disabled={isBusy}
                    className="w-full px-4 py-3 rounded-2xl bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-sm font-medium text-gray-800 dark:text-white lya:text-lya-text focus:outline-none focus:ring-2 focus:ring-orange-500/30 lya:focus:ring-lya-primary/30 resize-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Footer fijo con Total Contado en vivo */}
              <div className="px-6 py-4 bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex flex-col lg:flex-row items-center justify-between gap-4 shrink-0">
                <div className="text-center lg:text-left">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 dark:text-gray-500 lya:text-lya-text/50">
                    Total Efectivo Contado ({totals.totalPieces} piezas)
                  </p>
                  <p className="text-3xl font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums tracking-tight">
                    {formatMXN(totals.grandTotal)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 w-full lg:w-auto">
                  {shift.canCancelClosing && (
                    <button
                      type="button"
                      onClick={handleCancelShiftClose}
                      disabled={isBusy}
                      title="Cancela este corte y vuelve a recibir cobros en este mismo turno"
                      className="px-4 py-3.5 rounded-2xl font-bold text-xs bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400 md:hover:bg-red-100 dark:md:hover:bg-red-900/40 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {cancelling ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          Cancelando...
                        </>
                      ) : (
                        <>
                          <Undo2 size={15} />
                          Cancelar corte
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handlePauseAndClose}
                    disabled={isBusy}
                    className="flex-1 sm:flex-none px-5 py-3.5 rounded-2xl font-bold text-sm bg-white dark:bg-gray-800 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-gray-700 dark:text-gray-200 lya:text-lya-text md:hover:bg-gray-100 dark:md:hover:bg-gray-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {savingDraft ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      <>
                        <PauseCircle size={16} />
                        Pausar y seguir después
                      </>
                    )}
                  </button>

                  <motion.button
                    whileTap={!isBusy ? { scale: 0.97 } : {}}
                    type="button"
                    onClick={() => setShowFinalConfirm(true)}
                    disabled={isBusy}
                    className="flex-1 sm:flex-none px-6 py-3.5 rounded-2xl font-black text-sm text-white bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary lya:md:hover:opacity-90 shadow-lg shadow-orange-500/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Cerrando...
                      </>
                    ) : (
                      <>
                        <Lock size={17} />
                        Cerrar Turno
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de confirmación definitiva a pantalla completa */}
      <AnimatePresence>
        {isOpen && shift && showFinalConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[140] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 12 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-sm bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.25rem] p-6 sm:p-7 shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 text-center"
            >
              <div className="w-16 h-16 mx-auto rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4">
                <ShieldAlert size={32} />
              </div>
              <h4 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text mb-1.5">
                ¿Confirmar Corte Definitivo?
              </h4>
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 mb-5 leading-relaxed">
                Estás declarando exactamente{' '}
                <b className="text-gray-900 dark:text-white lya:text-lya-text text-sm">
                  {formatMXN(totals.grandTotal)}
                </b>{' '}
                en efectivo físico. Al confirmar, este corte quedará{' '}
                <b>cerrado e inmutable para siempre</b> y no podrás editarlo ni repetirlo.
              </p>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => !submitting && setShowFinalConfirm(false)}
                  disabled={submitting}
                  className="flex-1 py-3 rounded-2xl font-bold text-sm bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text disabled:opacity-50"
                >
                  Revisar conteo
                </button>
                <motion.button
                  whileTap={!submitting ? { scale: 0.96 } : {}}
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={submitting}
                  className="flex-1 py-3 rounded-2xl font-black text-sm text-white bg-emerald-600 md:hover:bg-emerald-700 lya:bg-lya-primary shadow-lg flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Cerrando...
                    </>
                  ) : (
                    'Sí, confirmar'
                  )}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};