// frontend/src/modules/reports/views/components/SavedReportDetailModal.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X,
  Lock,
  FileText,
  FileSpreadsheet,
  MessageCircle,
  Mail,
  Loader2,
  Phone,
  Link2,
  Check,
  ExternalLink,
  RotateCcw,
  Send,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  PackageMinus,
  Calendar,
} from 'lucide-react';
import {
  formatReportMoney,
  formatMexicoReportDateTime,
  buildSavedReportShareUrl,
  buildSavedReportWhatsAppUrl,
  OPEX_TRANSLATIONS,
} from '../../utils/reportExports';

export const SavedReportDetailModal = ({
  isOpen,
  report,
  loadingDetail = false,
  ownerWhatsapp = '',
  exportingPdfId = null,
  exportingExcelId = null,
  sendingEmailId = null,
  onDownloadPdf,
  onDownloadExcel,
  onSendEmail,
  onClose,
}) => {
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const normalizedOwnerPhone = useMemo(() => {
    const digits = String(ownerWhatsapp || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('52')) return digits.slice(2);
    return digits;
  }, [ownerWhatsapp]);

  useEffect(() => {
    if (isOpen) {
      setPhoneInput(normalizedOwnerPhone);
      setEmailInput('');
      setCopiedLink(false);
    }
  }, [isOpen, report?.id, normalizedOwnerPhone]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const shareUrl = useMemo(() => buildSavedReportShareUrl(report), [report]);
  const whatsappUrl = useMemo(
    () => buildSavedReportWhatsAppUrl(report, phoneInput),
    [report, phoneInput]
  );

  if (typeof document === 'undefined') return null;

  const snap = report?.snapshot || {};
  const kpis = snap.kpis || {
    totalIncome: Number(report?.totalIncome || 0),
    totalOpex: Number(report?.totalOpex || 0),
    totalMermas: Number(report?.totalMermas || 0),
    netProfit: Number(report?.netProfit || 0),
    ticketPromedio: Number(report?.ticketPromedio || 0),
  };
  const paymentMethods = Array.isArray(snap.paymentMethods) ? snap.paymentMethods : [];
  const dailyTotals = snap.dailyTotals || { cafeteria: 0, pasteleria: 0, global: 0 };
  const productSales = Array.isArray(snap.productSales) ? snap.productSales : [];
  const pasteleriaSales = Array.isArray(snap.pasteleriaSales) ? snap.pasteleriaSales : [];
  const expenseTransactions = Array.isArray(snap.expenseTransactions) ? snap.expenseTransactions : [];

  const isExportingPdf = Boolean(report?.id && exportingPdfId === report.id);
  const isExportingExcel = Boolean(report?.id && exportingExcelId === report.id);
  const isSendingEmail = Boolean(report?.id && sendingEmailId === report.id);
  const netProfit = Number(kpis.netProfit || 0);
  const creatorName = report?.creator?.fullName || report?.creator?.username || 'Administrador';

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      toast.success('Enlace oficial copiado al portapapeles');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    if (!report?.id || isSendingEmail) return;
    const ok = await onSendEmail(report.id, emailInput);
    if (ok && emailInput.trim()) {
      setEmailInput('');
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && report && (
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
                    {report.title}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-lg text-[0.65rem] font-mono font-black uppercase bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text">
                    {report.folio}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[0.65rem] font-black uppercase bg-gray-900 dark:bg-gray-700 lya:bg-lya-primary text-white">
                    <Lock size={10} /> Archivado
                  </span>
                </div>
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={12} className="text-orange-500 lya:text-lya-primary" />
                    Periodo: <b>{report.periodLabel}</b>
                  </span>
                  <span>·</span>
                  <span>
                    Guardado por: <b>{creatorName}</b> ({formatMexicoReportDateTime(report.createdAt)})
                  </span>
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
              {/* 1. KPIs del Cierre */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-emerald-50/70 dark:bg-emerald-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-emerald-200/70 dark:border-emerald-900/40 lya:border-lya-border/30">
                  <p className="text-[0.65rem] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <DollarSign size={12} /> Ingresos Totales
                  </p>
                  <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums tracking-tight">
                    {formatReportMoney(kpis.totalIncome)}
                  </p>
                  <p className="text-[0.68rem] font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
                    Ticket prom: {formatReportMoney(kpis.ticketPromedio)}
                  </p>
                </div>

                <div
                  className={`rounded-[1.75rem] p-4 border ${
                    netProfit >= 0
                      ? 'bg-emerald-50/85 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/40'
                      : 'bg-red-50/85 dark:bg-red-950/25 border-red-200/80 dark:border-red-900/40'
                  }`}
                >
                  <p className="text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1">
                    {netProfit >= 0 ? (
                      <TrendingUp size={12} className="text-emerald-600" />
                    ) : (
                      <TrendingDown size={12} className="text-red-600" />
                    )}
                    Utilidad Neta
                  </p>
                  <p
                    className={`text-2xl font-black mt-1 tabular-nums tracking-tight ${
                      netProfit >= 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {formatReportMoney(netProfit)}
                  </p>
                </div>

                <div className="bg-red-50/50 dark:bg-red-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-red-200/70 dark:border-red-900/40 lya:border-lya-border/30">
                  <p className="text-[0.65rem] font-black uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1">
                    <Wallet size={12} /> Gastos (OPEX)
                  </p>
                  <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1 tabular-nums tracking-tight">
                    {formatReportMoney(kpis.totalOpex)}
                  </p>
                </div>

                <div className="bg-amber-50/60 dark:bg-amber-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-amber-200/70 dark:border-amber-900/40 lya:border-lya-border/30">
                  <p className="text-[0.65rem] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <PackageMinus size={12} /> Mermas (Kardex)
                  </p>
                  <p className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-1 tabular-nums tracking-tight">
                    {formatReportMoney(kpis.totalMermas)}
                  </p>
                </div>
              </div>

              {report.notes && (
                <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                  <p className="text-[0.65rem] font-black uppercase tracking-wider text-gray-400 mb-1">
                    Notas del Cierre
                  </p>
                  <p className="text-xs font-medium text-gray-700 dark:text-gray-300 lya:text-lya-text leading-relaxed break-words">
                    {report.notes}
                  </p>
                </div>
              )}

              {/* 2. Detalle del Snapshot */}
              {loadingDetail ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-gray-400">
                  <Loader2 size={18} className="animate-spin text-orange-500" />
                  Cargando desglose archivado...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Ingresos por Origen y Métodos de Pago */}
                  <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text">
                      Origen y Métodos de Pago
                    </h4>

                    <div className="space-y-1.5 text-xs font-bold">
                      <div className="flex justify-between text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                        <span>Cafetería</span>
                        <span className="tabular-nums font-black text-gray-900 dark:text-white lya:text-lya-text">
                          {formatReportMoney(dailyTotals.cafeteria)}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                        <span>Pastelería</span>
                        <span className="tabular-nums font-black text-gray-900 dark:text-white lya:text-lya-text">
                          {formatReportMoney(dailyTotals.pasteleria)}
                        </span>
                      </div>
                    </div>

                    {paymentMethods.length > 0 && (
                      <div className="pt-2.5 border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 space-y-1.5 text-xs font-bold">
                        {paymentMethods.map((pm, idx) => (
                          <div key={idx} className="flex justify-between text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                            <span>{pm.name}</span>
                            <span className="tabular-nums font-black text-blue-600 dark:text-blue-400">
                              {formatReportMoney(pm.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Resumen de Contenido Archivado */}
                  <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5">
                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text">
                      Resumen del Archivo Inmutable
                    </h4>
                    <div className="space-y-1.5 text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text/80">
                      <div className="flex justify-between">
                        <span>Productos de Cafetería incluidos</span>
                        <span className="font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums">
                          {productSales.length}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Categorías de Pastelería incluidas</span>
                        <span className="font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums">
                          {pasteleriaSales.length}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Gastos Operativos detallados</span>
                        <span className="font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums">
                          {expenseTransactions.length}
                        </span>
                      </div>
                    </div>

                    {expenseTransactions.length > 0 && (
                      <div className="pt-2.5 border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 max-h-28 overflow-y-auto custom-scrollbar space-y-1.5">
                        {expenseTransactions.slice(0, 4).map((g, idx) => {
                          const catKey = g.category ? String(g.category).toUpperCase() : 'NONE';
                          return (
                            <div key={g.id || idx} className="flex justify-between gap-2 text-xs">
                              <span className="font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 truncate">
                                {OPEX_TRANSLATIONS[catKey] || g.category}: {g.description}
                              </span>
                              <span className="font-black text-red-600 dark:text-red-400 tabular-nums shrink-0">
                                {formatReportMoney(g.amount)}
                              </span>
                            </div>
                          );
                        })}
                        {expenseTransactions.length > 4 && (
                          <p className="text-[0.68rem] font-bold text-gray-400">
                            +{expenseTransactions.length - 4} gasto(s) más en el PDF / Excel
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Compartir: WhatsApp + Correo (Brevo) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* WhatsApp */}
                <div className="bg-emerald-50/70 dark:bg-emerald-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-emerald-200/80 dark:border-emerald-900/40 lya:border-lya-border/40 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <MessageCircle size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-white lya:text-lya-text">
                        Enviar por WhatsApp
                      </h4>
                      <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/65">
                        Resumen ejecutivo + link oficial al PDF
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1 px-0.5">
                      <label className="text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                        Número destino (opcional)
                      </label>
                      {normalizedOwnerPhone && phoneInput !== normalizedOwnerPhone && (
                        <button
                          type="button"
                          onClick={() => setPhoneInput(normalizedOwnerPhone)}
                          className="text-[0.68rem] font-black text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                        >
                          <RotateCcw size={10} /> Usar dueño
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Phone
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                      />
                      <input
                        type="tel"
                        inputMode="numeric"
                        placeholder="10 dígitos (o vacío para elegir contacto)"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value.replace(/[^\d]/g, '').slice(0, 13))}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200 dark:border-emerald-800/50 text-xs font-bold text-gray-900 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-emerald-500/30"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <motion.a
                      whileTap={{ scale: 0.97 }}
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 md:hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 no-underline shadow-sm transition-colors"
                    >
                      <MessageCircle size={15} />
                      WhatsApp
                    </motion.a>
                    {shareUrl && (
                      <>
                        <motion.button
                          whileTap={{ scale: 0.94 }}
                          type="button"
                          onClick={handleCopyLink}
                          title="Copiar enlace oficial"
                          className="px-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1 transition-colors"
                        >
                          {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                        </motion.button>
                        <motion.a
                          whileTap={{ scale: 0.94 }}
                          href={shareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Abrir vista web oficial"
                          className="px-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1 no-underline transition-colors"
                        >
                          <ExternalLink size={14} />
                        </motion.a>
                      </>
                    )}
                  </div>
                </div>

                {/* Correo (Brevo) */}
                <form
                  onSubmit={handleEmailSubmit}
                  className="bg-blue-50/60 dark:bg-blue-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-blue-200/80 dark:border-blue-900/40 lya:border-lya-border/40 space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Mail size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-white lya:text-lya-text">
                        Enviar por Correo
                      </h4>
                      <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/65">
                        Déjalo vacío para enviar a Administradores
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-1 px-0.5">
                      Correo destino (ej. contador o dueño)
                    </label>
                    <input
                      type="email"
                      placeholder="contador@ejemplo.com (o vacío = Admins)"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-blue-200 dark:border-blue-800/50 text-xs font-bold text-gray-900 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>

                  <motion.button
                    whileTap={!isSendingEmail ? { scale: 0.97 } : {}}
                    type="submit"
                    disabled={isSendingEmail}
                    className="w-full py-2.5 px-3 rounded-xl bg-blue-600 md:hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
                  >
                    {isSendingEmail ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        Enviando correo...
                      </>
                    ) : (
                      <>
                        <Send size={14} />
                        {emailInput.trim() ? 'Enviar a este correo' : 'Enviar a Administradores'}
                      </>
                    )}
                  </motion.button>
                </form>
              </div>
            </div>

            {/* Footer Acciones (Sin botón Cerrar duplicado) */}
            <div className="px-6 py-4 bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex flex-wrap items-center gap-2.5 shrink-0">
              <motion.button
                whileTap={!isExportingPdf ? { scale: 0.97 } : {}}
                type="button"
                onClick={() => onDownloadPdf(report)}
                disabled={isExportingPdf}
                className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-red-600 md:hover:bg-red-700 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-red-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isExportingPdf ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                {isExportingPdf ? 'Generando PDF...' : 'Descargar PDF'}
              </motion.button>

              <motion.button
                whileTap={!isExportingExcel ? { scale: 0.97 } : {}}
                type="button"
                onClick={() => onDownloadExcel(report)}
                disabled={isExportingExcel}
                className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-emerald-600 md:hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isExportingExcel ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <FileSpreadsheet size={16} />
                )}
                {isExportingExcel ? 'Generando Excel...' : 'Descargar Excel'}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};