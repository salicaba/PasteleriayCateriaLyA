// frontend/src/modules/cash/views/components/ShiftAuditModal.jsx
import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X,
  Lock,
  Banknote,
  Landmark,
  Coffee,
  Cake,
  AlertTriangle,
  Users,
  Loader2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Coins,
  Receipt,
  FileText,
  FileDown,
} from 'lucide-react';
import {
  formatMXN,
  formatMexicoDateTime,
  formatMexicoTime,
  getUserShortName,
  getDifferenceMeta,
} from '../../utils/shiftFormatters';
import { downloadShiftPdf } from '../../utils/shiftPdfGenerator';
import { ShiftDigitalReceiptModal } from './ShiftDigitalReceiptModal';

export const ShiftAuditModal = ({
  isOpen,
  shift,
  transactions = [],
  loadingDetail = false,
  isJustClosed = false,
  isAdmin = false,
  printerEnabled = false,
  ownerWhatsapp = '',
  printingShiftId = null,
  sendingEmailShiftId = null,
  onPrint,
  onSendEmail,
  onClose,
}) => {
  const [txFilter, setTxFilter] = useState('ALL'); // 'ALL' | 'CASH' | 'TRANSFER' | 'ISSUES'
  const [showAllDenoms, setShowAllDenoms] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsReceiptModalOpen(false);
    }
  }, [isOpen, shift?.id]);

  useEffect(() => {
    if (!isOpen || isReceiptModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isReceiptModalOpen, onClose]);

  const diffMeta = useMemo(
    () => getDifferenceMeta(shift?.difference || 0),
    [shift?.difference]
  );

  const participants = useMemo(
    () => (Array.isArray(shift?.auditSnapshot?.byUser) ? shift.auditSnapshot.byUser : []),
    [shift?.auditSnapshot]
  );

  const denominations = useMemo(() => {
    const list = Array.isArray(shift?.denominations) ? shift.denominations : [];
    if (showAllDenoms) return list;
    return list.filter((d) => Number(d.count) > 0);
  }, [shift?.denominations, showAllDenoms]);

  const filteredTransactions = useMemo(() => {
    if (!Array.isArray(transactions)) return [];
    return transactions.filter((tx) => {
      const isCancelled = tx.status === 'CANCELLED';
      const isRefund =
        tx.type === 'EXPENSE' ||
        tx.expenseCategory === 'REFUND' ||
        Number(tx.amount) < 0;
      const method = String(tx.paymentMethod || 'CASH').toUpperCase();

      if (txFilter === 'CASH') return !isCancelled && method === 'CASH';
      if (txFilter === 'TRANSFER') return !isCancelled && method === 'TRANSFER';
      if (txFilter === 'ISSUES') return isCancelled || isRefund;
      return true;
    });
  }, [transactions, txFilter]);

  const handleDownloadPdf = async () => {
    if (!shift || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadShiftPdf(shift);
      toast.success('Reporte PDF (Carta) descargado correctamente');
    } catch (err) {
      console.error('Error generando PDF del corte:', err);
      toast.error('No se pudo generar el PDF del corte');
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {isOpen && shift && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
              }}
              className="fixed inset-0 z-[140] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 14 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="w-full max-w-4xl max-h-[94dvh] bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 flex flex-col overflow-hidden"
              >
                {/* Header */}
                <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/20 flex items-start justify-between gap-4 shrink-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
                        {isJustClosed ? 'Corte Confirmado · Resumen Final' : 'Auditoría de Corte de Caja'}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-lg text-[0.65rem] font-mono font-black uppercase bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text">
                        {shift.folio}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[0.65rem] font-black uppercase bg-gray-900 dark:bg-gray-700 lya:bg-lya-primary text-white">
                        <Lock size={10} /> Inmutable
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
                      Abrió: <b>{getUserShortName(shift.opener)}</b> ({formatMexicoDateTime(shift.openedAt)}) · Cerró:{' '}
                      <b>{getUserShortName(shift.closer)}</b> ({formatMexicoDateTime(shift.closedAt)})
                    </p>
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar"
                    title="Cerrar"
                    className="p-2.5 rounded-full bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 md:hover:text-gray-900 dark:md:hover:text-white transition-colors shrink-0"
                  >
                    <X size={18} />
                  </motion.button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-5">
                  {/* 1. Hero Semáforo de Diferencia */}
                  <div className={`rounded-[2rem] p-5 border ${diffMeta.cardClass}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[0.68rem] font-black uppercase tracking-wider border ${diffMeta.badgeClass}`}>
                          {diffMeta.status === 'BALANCED' ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <AlertTriangle size={13} />
                          )}
                          {diffMeta.label}
                        </span>
                        <p className="text-3xl sm:text-4xl font-black mt-2 tabular-nums tracking-tight">
                          {diffMeta.signedText}
                        </p>
                        <p className="text-xs font-semibold opacity-80 mt-0.5">
                          {diffMeta.status === 'BALANCED'
                            ? 'El efectivo físico coincide exactamente con el sistema.'
                            : diffMeta.status === 'SHORTAGE'
                            ? 'Faltó efectivo en cajón respecto a lo esperado. Queda registrado para revisión con el dueño.'
                            : 'Sobró efectivo en cajón respecto a lo esperado. Queda registrado para revisión con el dueño.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 shrink-0">
                        <div className="bg-white/80 dark:bg-gray-900/70 lya:bg-lya-surface/90 rounded-2xl px-4 py-3 border border-black/5 dark:border-white/10">
                          <p className="text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                            Esperado
                          </p>
                          <p className="text-lg font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums mt-0.5">
                            {formatMXN(shift.expectedCash)}
                          </p>
                        </div>
                        <div className="bg-white/80 dark:bg-gray-900/70 lya:bg-lya-surface/90 rounded-2xl px-4 py-3 border border-black/5 dark:border-white/10">
                          <p className="text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                            Contado
                          </p>
                          <p className="text-lg font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums mt-0.5">
                            {formatMXN(shift.countedAmount)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 2. Tarjetas: Cajón Físico | Transferencias | Cancelaciones */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 flex flex-col justify-between space-y-2.5">
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]">
                          <Banknote size={17} />
                          <h4 className="text-xs font-black uppercase tracking-wider">Cajón Físico (Efectivo)</h4>
                        </div>
                        <div className="space-y-1.5 text-xs font-bold">
                          <div className="flex justify-between text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                            <span>Fondo inicial</span>
                            <span className="tabular-nums">{formatMXN(shift.openingAmount)}</span>
                          </div>
                          <div className="flex justify-between text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]">
                            <span>+ Cobros efectivo</span>
                            <span className="tabular-nums">+{formatMXN(shift.cashSalesTotal)}</span>
                          </div>
                          <div className="flex justify-between text-red-500 dark:text-red-400">
                            <span>- Devol. efectivo</span>
                            <span className="tabular-nums">-{formatMXN(shift.cashRefundsTotal)}</span>
                          </div>
                          <div className="pt-2 border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex justify-between text-sm font-black text-gray-900 dark:text-white lya:text-lya-text">
                            <span>Esperado</span>
                            <span className="tabular-nums">{formatMXN(shift.expectedCash)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-dashed border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1">
                          <Coffee size={12} className="text-orange-500" /> {formatMXN(shift.cafeteriaCashTotal)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Cake size={12} className="text-pink-500" /> {formatMXN(shift.pasteleriaCashTotal)}
                        </span>
                      </div>
                    </div>

                    <div className="bg-blue-50/60 dark:bg-blue-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-blue-200/70 dark:border-blue-900/40 lya:border-lya-border/30 flex flex-col justify-between space-y-2.5">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-blue-600 dark:text-blue-400">
                          <div className="flex items-center gap-2">
                            <Landmark size={17} />
                            <h4 className="text-xs font-black uppercase tracking-wider">Transferencias</h4>
                          </div>
                          <span className="text-[0.62rem] font-black uppercase px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 shrink-0">
                            Solo Banco
                          </span>
                        </div>

                        <p className="text-2xl font-black text-blue-700 dark:text-blue-300 tabular-nums tracking-tight">
                          {formatMXN(shift.transferTotal)}
                        </p>

                        <div className="space-y-1 text-xs font-bold">
                          <div className="flex justify-between text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                            <span className="inline-flex items-center gap-1.5">
                              <Coffee size={12} className="text-orange-500" /> Cafetería
                            </span>
                            <span className="tabular-nums">{formatMXN(shift.transferCafeteriaTotal)}</span>
                          </div>
                          <div className="flex justify-between text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                            <span className="inline-flex items-center gap-1.5">
                              <Cake size={12} className="text-pink-500" /> Pastelería
                            </span>
                            <span className="tabular-nums">{formatMXN(shift.transferPasteleriaTotal)}</span>
                          </div>
                        </div>
                      </div>

                      <p className="text-[0.68rem] font-medium text-blue-700/80 dark:text-blue-300/70 leading-snug pt-2 border-t border-blue-200/50 dark:border-blue-900/40">
                        No se suma al efectivo físico. Verificar montos directamente en la app bancaria del dueño.
                      </p>
                    </div>

                    <div className="bg-red-50/50 dark:bg-red-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-red-200/70 dark:border-red-900/40 lya:border-lya-border/30 flex flex-col justify-between space-y-2.5">
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                          <XCircle size={17} />
                          <h4 className="text-xs font-black uppercase tracking-wider">Cancelaciones y Dev.</h4>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="min-w-0 bg-white/80 dark:bg-gray-900/60 lya:bg-lya-surface rounded-2xl px-2.5 py-2.5 border border-red-100 dark:border-red-900/30">
                            <p className="text-[0.62rem] font-black uppercase tracking-tight text-gray-400 truncate">
                              Canceladas
                            </p>
                            <p className="text-lg font-black text-red-600 dark:text-red-400 leading-tight mt-0.5 tabular-nums">
                              {shift.cancelledCount || 0}
                            </p>
                            <p className="text-xs font-bold text-gray-600 dark:text-gray-300 tabular-nums truncate">
                              {formatMXN(shift.cancelledAmount)}
                            </p>
                          </div>
                          <div className="min-w-0 bg-white/80 dark:bg-gray-900/60 lya:bg-lya-surface rounded-2xl px-2.5 py-2.5 border border-red-100 dark:border-red-900/30">
                            <p className="text-[0.62rem] font-black uppercase tracking-tight text-gray-400 truncate">
                              Devoluciones
                            </p>
                            <p className="text-lg font-black text-amber-600 dark:text-amber-400 leading-tight mt-0.5 tabular-nums">
                              {shift.refundsCount || 0}
                            </p>
                            <p className="text-xs font-bold text-gray-600 dark:text-gray-300 tabular-nums truncate">
                              {formatMXN(shift.refundsAmount)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <p className="text-[0.68rem] font-medium text-gray-500 dark:text-gray-400 leading-snug pt-2 border-t border-red-200/40 dark:border-red-900/30">
                        Cobros activos procesados en el turno:{' '}
                        <b className="text-gray-800 dark:text-gray-200 lya:text-lya-text">
                          {shift.auditSnapshot?.activeIncomeCount ?? 0}
                        </b>
                      </p>
                    </div>
                  </div>

                  {/* 3. Participación de cajeros en el turno */}
                  {participants.length > 0 && (
                    <div className="bg-gray-50/90 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text flex items-center gap-2">
                          <Users size={15} className="text-orange-500 lya:text-lya-primary" />
                          Participación en Cobros del Turno ({participants.length})
                        </h4>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {participants.map((p, idx) => (
                          <div
                            key={p.userId || idx}
                            className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-2xl p-3 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-black text-gray-900 dark:text-white lya:text-lya-text truncate">
                                {p.fullName}
                              </p>
                              <p className="text-xs font-semibold text-gray-400 mt-0.5">
                                {p.operationsCount} cobro(s)
                                {p.cancelledCount > 0 ? ` · ${p.cancelledCount} cancel.` : ''}
                              </p>
                            </div>
                            <div className="text-right text-xs font-bold shrink-0">
                              <p className="text-emerald-600 dark:text-emerald-400 lya:text-[#03543F] tabular-nums">
                                Efec: {formatMXN(p.cashNet)}
                              </p>
                              <p className="text-blue-600 dark:text-blue-400 tabular-nums">
                                Transf: {formatMXN(p.transfers)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4. Denominaciones declaradas */}
                  <div className="bg-gray-50/90 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text flex items-center gap-2">
                        <Coins size={15} className="text-amber-500 lya:text-lya-primary" />
                        Desglose de Denominaciones Declaradas
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowAllDenoms((v) => !v)}
                        className="text-xs font-black text-orange-600 dark:text-orange-400 lya:text-lya-primary hover:underline"
                      >
                        {showAllDenoms ? 'Solo con piezas' : 'Ver todas'}
                      </button>
                    </div>

                    {denominations.length === 0 ? (
                      <p className="text-xs font-medium text-gray-400 italic py-2">
                        Se declararon $0.00 en efectivo físico (0 piezas).
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {denominations.map((d) => (
                          <div
                            key={d.denom}
                            className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-xl px-3 py-2 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex items-center justify-between gap-2"
                          >
                            <span className="text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text">
                              <b>{d.count}</b> × ${Number(d.denom) < 1 ? '0.50' : d.denom}
                            </span>
                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 lya:text-[#03543F] tabular-nums">
                              {formatMXN(d.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 5. Notas */}
                  {(shift.openingNotes || shift.closingNotes) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {shift.openingNotes && (
                        <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                          <p className="text-[0.65rem] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1 mb-1">
                            <FileText size={11} /> Nota de apertura
                          </p>
                          <p className="text-xs font-medium text-gray-700 dark:text-gray-300 lya:text-lya-text">
                            {shift.openingNotes}
                          </p>
                        </div>
                      )}
                      {shift.closingNotes && (
                        <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                          <p className="text-[0.65rem] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1 mb-1">
                            <FileText size={11} /> Observaciones de cierre
                          </p>
                          <p className="text-xs font-medium text-gray-700 dark:text-gray-300 lya:text-lya-text">
                            {shift.closingNotes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 6. Movimientos y Cancelaciones del Turno (Solo Admin al auditar) */}
                  {isAdmin && !isJustClosed && (
                    <div className="bg-gray-50/90 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text flex items-center gap-2">
                          <Receipt size={15} className="text-orange-500 lya:text-lya-primary" />
                          Movimientos del Turno ({filteredTransactions.length})
                        </h4>

                        <div className="flex flex-wrap gap-1">
                          {[
                            { id: 'ALL', label: 'Todos' },
                            { id: 'CASH', label: 'Efectivo' },
                            { id: 'TRANSFER', label: 'Transf.' },
                            { id: 'ISSUES', label: 'Cancel./Dev.' },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setTxFilter(tab.id)}
                              className={`px-2.5 py-1 rounded-lg text-[0.65rem] font-black uppercase transition-colors ${
                                txFilter === tab.id
                                  ? 'bg-gray-900 dark:bg-white lya:bg-lya-primary text-white dark:text-gray-900'
                                  : 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-500 dark:text-gray-400'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {loadingDetail ? (
                        <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-gray-400">
                          <Loader2 size={16} className="animate-spin text-orange-500" />
                          Cargando movimientos del turno...
                        </div>
                      ) : filteredTransactions.length === 0 ? (
                        <p className="text-xs font-medium text-gray-400 text-center py-6">
                          No hay movimientos en esta categoría para este turno.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                          {filteredTransactions.map((tx) => {
                            const isCancelled = tx.status === 'CANCELLED';
                            const isRefund =
                              tx.type === 'EXPENSE' ||
                              tx.expenseCategory === 'REFUND' ||
                              Number(tx.amount) < 0;
                            const isTransfer = String(tx.paymentMethod || '').toUpperCase() === 'TRANSFER';

                            return (
                              <div
                                key={tx.id}
                                className={`p-3 rounded-2xl border flex items-start justify-between gap-3 text-xs ${
                                  isCancelled
                                    ? 'bg-red-50/70 dark:bg-red-950/20 border-red-200/60 dark:border-red-900/40'
                                    : isRefund
                                    ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/60 dark:border-amber-900/40'
                                    : 'bg-white dark:bg-gray-900 lya:bg-lya-surface border-gray-100 dark:border-gray-800 lya:border-lya-border/30'
                                }`}
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono font-bold text-[0.65rem] text-gray-400">
                                      {formatMexicoTime(tx.createdAt)}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[0.6rem] font-black uppercase ${
                                        tx.source === 'PASTELERIA'
                                          ? 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300'
                                          : 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300'
                                      }`}
                                    >
                                      {tx.source}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[0.6rem] font-black uppercase ${
                                        isTransfer
                                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                      }`}
                                    >
                                      {isTransfer ? 'Transferencia' : 'Efectivo'}
                                    </span>
                                    {isCancelled && (
                                      <span className="px-1.5 py-0.5 rounded text-[0.6rem] font-black uppercase bg-red-600 text-white">
                                        Anulado
                                      </span>
                                    )}
                                    {isRefund && !isCancelled && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[0.6rem] font-black uppercase bg-amber-600 text-white">
                                        <RotateCcw size={9} /> Devolución
                                      </span>
                                    )}
                                  </div>
                                  <p
                                    className={`font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text break-words ${
                                      isCancelled ? 'line-through opacity-60' : ''
                                    }`}
                                  >
                                    {tx.description}
                                  </p>
                                  <p className="text-[0.68rem] font-semibold text-gray-400">
                                    Cobró: {getUserShortName(tx.creator, 'Sistema')}
                                    {tx.canceller ? ` · Anuló: ${getUserShortName(tx.canceller)}` : ''}
                                  </p>
                                </div>

                                <span
                                  className={`font-black text-sm tabular-nums whitespace-nowrap ${
                                    isCancelled
                                      ? 'line-through text-gray-400'
                                      : isRefund
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]'
                                  }`}
                                >
                                  {isRefund && !isCancelled ? '-' : ''}
                                  {formatMXN(Math.abs(Number(tx.amount || 0)))}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Acciones (Sin botón Cerrar duplicado) */}
                <div className="px-6 py-4 bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex flex-wrap items-center gap-2.5 shrink-0">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => setIsReceiptModalOpen(true)}
                    className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-gray-900 md:hover:bg-gray-800 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-primary lya:md:hover:opacity-90 text-white font-black text-xs uppercase tracking-wider shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <Receipt size={16} />
                    Comprobante Digital
                  </motion.button>

                  <motion.button
                    whileTap={!downloadingPdf ? { scale: 0.97 } : {}}
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloadingPdf}
                    className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-red-600 md:hover:bg-red-700 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-red-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {downloadingPdf ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <FileDown size={16} />
                    )}
                    {downloadingPdf ? 'Generando PDF...' : 'Descargar PDF'}
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Modal de Vista Previa de Ticket Térmico + WhatsApp + Correo + Imprimir */}
      <ShiftDigitalReceiptModal
        isOpen={isReceiptModalOpen}
        shift={shift}
        printerEnabled={printerEnabled}
        ownerWhatsapp={ownerWhatsapp}
        printingShiftId={printingShiftId}
        sendingEmailShiftId={sendingEmailShiftId}
        onPrint={onPrint}
        onSendEmail={onSendEmail}
        onClose={() => setIsReceiptModalOpen(false)}
      />
    </>
  );
};