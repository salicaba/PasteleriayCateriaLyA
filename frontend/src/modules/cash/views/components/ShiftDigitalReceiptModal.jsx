// frontend/src/modules/cash/views/components/ShiftDigitalReceiptModal.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import JsBarcode from 'jsbarcode';
import toast from 'react-hot-toast';
import {
  X,
  Receipt,
  Printer,
  MessageCircle,
  Mail,
  Send,
  Loader2,
  Phone,
  Link2,
  Check,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import {
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
  getDifferenceMeta,
  buildShiftWhatsAppUrl,
  buildShiftShareUrl,
} from '../../utils/shiftFormatters';

export const ShiftDigitalReceiptModal = ({
  isOpen,
  shift,
  printerEnabled = false,
  ownerWhatsapp = '',
  printingShiftId = null,
  sendingEmailShiftId = null,
  onPrint,
  onSendEmail,
  onClose,
}) => {
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const barcodeRef = useRef(null);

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
  }, [isOpen, shift?.id, normalizedOwnerPhone]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const diffMeta = useMemo(
    () => getDifferenceMeta(shift?.difference || 0),
    [shift?.difference]
  );

  const participants = useMemo(
    () => (Array.isArray(shift?.auditSnapshot?.byUser) ? shift.auditSnapshot.byUser : []),
    [shift?.auditSnapshot]
  );

  const denomsUsed = useMemo(() => {
    const list = Array.isArray(shift?.denominations) ? shift.denominations : [];
    return list.filter((d) => Number(d.count) > 0);
  }, [shift?.denominations]);

  const shareUrl = useMemo(() => buildShiftShareUrl(shift), [shift]);

  const whatsappUrl = useMemo(
    () => buildShiftWhatsAppUrl(shift, phoneInput),
    [shift, phoneInput]
  );

  const isPrinting = Boolean(shift?.id && printingShiftId === shift.id);
  const isSendingEmail = Boolean(shift?.id && sendingEmailShiftId === shift.id);
  const folio = String(shift?.folio || '').trim().toUpperCase();

  useEffect(() => {
    if (!isOpen || !folio) return;
    const frame = requestAnimationFrame(() => {
      if (!barcodeRef.current) return;
      try {
        JsBarcode(barcodeRef.current, folio, {
          format: 'CODE128',
          width: 1.7,
          height: 46,
          displayValue: true,
          font: 'monospace',
          fontOptions: 'bold',
          fontSize: 12,
          textMargin: 4,
          margin: 6,
          background: '#FFFFFF',
          lineColor: '#0f172a',
        });
      } catch (err) {
        console.error('Error renderizando código de barras del corte:', err);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, folio]);

  const handleCopyShareLink = async () => {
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
    if (!shift?.id || !onSendEmail || isSendingEmail) return;
    const ok = await onSendEmail(shift.id, emailInput);
    if (ok && emailInput.trim()) {
      setEmailInput('');
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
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
          className="fixed inset-0 z-[150] bg-black/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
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
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-orange-100 dark:bg-orange-500/20 lya:bg-lya-primary/15 text-orange-600 dark:text-orange-400 lya:text-lya-primary flex items-center justify-center shrink-0">
                  <Receipt size={22} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight truncate">
                    Comprobante Digital de Corte
                  </h3>
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 truncate">
                    Vista previa térmica, envío por WhatsApp, correo e impresión
                  </p>
                </div>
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

            {/* Cuerpo 2 columnas */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6">
              <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-5 items-start">
                {/* IZQUIERDA: VISTA PREVIA TICKET TÉRMICO (80mm) */}
                <div className="bg-gray-100/90 dark:bg-gray-950/70 lya:bg-lya-bg rounded-[1.75rem] p-4 sm:p-5 border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/30 flex justify-center">
                  <div className="w-full max-w-[330px] bg-white text-slate-900 rounded-2xl shadow-lg border border-slate-200 p-5 font-mono text-xs leading-relaxed select-text">
                    <div className="text-center pb-3 border-b border-dashed border-slate-300">
                      <p
                        className="text-4xl font-black text-slate-900 leading-none"
                        style={{ fontFamily: 'Times New Roman, serif', fontStyle: 'italic' }}
                      >
                        𝓛𝔂𝓪
                      </p>
                      <p className="text-[0.65rem] font-sans font-extrabold uppercase tracking-widest text-slate-500 mt-1.5">
                        Pastelería &amp; Cafetería
                      </p>
                      <p className="text-[0.65rem] font-sans text-slate-400">
                        Pijijiapan, Chiapas
                      </p>
                      <p className="mt-2.5 text-xs font-black tracking-widest uppercase text-slate-900">
                        CORTE DE CAJA
                      </p>
                    </div>

                    <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[0.7rem]">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Apertura:</span>
                        <span className="font-bold text-right">{formatMexicoDateTime(shift.openedAt)}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Abrió:</span>
                        <span className="font-bold text-right truncate">{getUserShortName(shift.opener)}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Cierre:</span>
                        <span className="font-bold text-right">{formatMexicoDateTime(shift.closedAt)}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Cerró:</span>
                        <span className="font-bold text-right truncate">{getUserShortName(shift.closer)}</span>
                      </div>
                    </div>

                    <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[0.7rem]">
                      <p className="text-[0.65rem] font-black uppercase tracking-wider text-slate-700 mb-1">
                        CAJÓN FÍSICO (EFECTIVO)
                      </p>
                      <div className="flex justify-between">
                        <span>Fondo Inicial:</span>
                        <span className="font-bold">{formatMXN(shift.openingAmount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>+ Cobros Efect.:</span>
                        <span className="font-bold">+{formatMXN(shift.cashSalesTotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>- Devol. Efect.:</span>
                        <span className="font-bold">-{formatMXN(shift.cashRefundsTotal)}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-dotted border-slate-300 font-black">
                        <span>= Esperado:</span>
                        <span>{formatMXN(shift.expectedCash)}</span>
                      </div>
                      <div className="flex justify-between font-black">
                        <span>Contado Físico:</span>
                        <span>{formatMXN(shift.countedAmount)}</span>
                      </div>
                      <div className="mt-2 pt-1.5 border-t border-dotted border-slate-300 flex justify-between items-center font-black text-xs">
                        <span>RESULTADO:</span>
                        <span
                          className={
                            diffMeta.status === 'BALANCED'
                              ? 'text-emerald-700'
                              : diffMeta.status === 'SHORTAGE'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {diffMeta.label.toUpperCase()} ({diffMeta.signedText})
                        </span>
                      </div>
                    </div>

                    <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[0.7rem]">
                      <p className="text-[0.65rem] font-black uppercase tracking-wider text-slate-700 mb-1">
                        EFECTIVO POR MÓDULO (NETO)
                      </p>
                      <div className="flex justify-between">
                        <span>Cafetería:</span>
                        <span className="font-bold">{formatMXN(shift.cafeteriaCashTotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pastelería:</span>
                        <span className="font-bold">{formatMXN(shift.pasteleriaCashTotal)}</span>
                      </div>
                    </div>

                    <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[0.7rem]">
                      <p className="text-[0.65rem] font-black uppercase tracking-wider text-slate-700 mb-1">
                        TRANSFERENCIAS (SOLO BANCO)
                      </p>
                      <div className="flex justify-between">
                        <span>Cafetería:</span>
                        <span className="font-bold">{formatMXN(shift.transferCafeteriaTotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pastelería:</span>
                        <span className="font-bold">{formatMXN(shift.transferPasteleriaTotal)}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-dotted border-slate-300 font-black">
                        <span>Total Transf.:</span>
                        <span>{formatMXN(shift.transferTotal)}</span>
                      </div>
                    </div>

                    <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[0.7rem]">
                      <p className="text-[0.65rem] font-black uppercase tracking-wider text-slate-700 mb-1">
                        AUDITORÍA DEL TURNO
                      </p>
                      <div className="flex justify-between">
                        <span>Cobros activos:</span>
                        <span className="font-bold">{shift.auditSnapshot?.activeIncomeCount ?? 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Cancelaciones:</span>
                        <span className="font-bold">
                          {shift.cancelledCount || 0} ({formatMXN(shift.cancelledAmount)})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Devoluciones:</span>
                        <span className="font-bold">
                          {shift.refundsCount || 0} ({formatMXN(shift.refundsAmount)})
                        </span>
                      </div>
                    </div>

                    {participants.length > 0 && (
                      <div className="py-3 border-b border-dashed border-slate-300 space-y-1.5 text-[0.68rem]">
                        <p className="text-[0.65rem] font-black uppercase tracking-wider text-slate-700">
                          PARTICIPACIÓN EN COBROS
                        </p>
                        {participants.map((p, idx) => (
                          <div key={p.userId || idx}>
                            <p className="font-bold truncate">
                              {p.fullName} ({p.operationsCount})
                            </p>
                            <div className="flex justify-between text-slate-600">
                              <span>Efec: {formatMXN(p.cashNet)}</span>
                              <span>Transf: {formatMXN(p.transfers)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {denomsUsed.length > 0 && (
                      <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[0.7rem]">
                        <p className="text-[0.65rem] font-black uppercase tracking-wider text-slate-700 mb-1">
                          DENOMINACIONES DECLARADAS
                        </p>
                        {denomsUsed.map((d) => (
                          <div key={d.denom} className="flex justify-between">
                            <span>
                              {d.count} × ${Number(d.denom) < 1 ? '0.50' : d.denom}
                            </span>
                            <span className="font-bold">{formatMXN(d.subtotal)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {shift.closingNotes && (
                      <div className="py-3 border-b border-dashed border-slate-300 text-[0.68rem]">
                        <p className="font-black uppercase text-slate-700 mb-0.5">OBSERVACIONES:</p>
                        <p className="text-slate-600 break-words">{shift.closingNotes}</p>
                      </div>
                    )}

                    <div className="pt-3 text-center">
                      <canvas ref={barcodeRef} className="max-w-full mx-auto block" />
                      <p className="text-[0.6rem] font-black uppercase tracking-widest text-slate-500 mt-1">
                        *** CORTE INMUTABLE ***
                      </p>
                    </div>
                  </div>
                </div>

                {/* DERECHA: PANEL DE ACCIONES (WHATSAPP + CORREO + IMPRESIÓN TÉRMICA) */}
                <div className="space-y-4">
                  {/* 1. Tarjeta WhatsApp */}
                  <div className="bg-emerald-50/70 dark:bg-emerald-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-emerald-200/80 dark:border-emerald-900/40 lya:border-lya-border/40 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <MessageCircle size={18} />
                      </div>
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-white lya:text-lya-text">
                          Enviar por WhatsApp
                        </h4>
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/65">
                          Resumen + enlace oficial inmutable
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1 px-0.5">
                        <label
                          htmlFor="shift-whatsapp-phone"
                          className="text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60"
                        >
                          Número destino (10 dígitos)
                        </label>
                        {normalizedOwnerPhone && phoneInput !== normalizedOwnerPhone && (
                          <button
                            type="button"
                            onClick={() => setPhoneInput(normalizedOwnerPhone)}
                            className="text-[0.68rem] font-black text-emerald-700 dark:text-emerald-400 lya:text-lya-primary inline-flex items-center gap-1 hover:underline"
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
                          id="shift-whatsapp-phone"
                          type="tel"
                          inputMode="numeric"
                          placeholder="Ej. 9181234567 (o vacío para elegir contacto)"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value.replace(/[^\d]/g, '').slice(0, 13))}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200 dark:border-emerald-800/50 lya:border-lya-border/40 text-xs font-bold text-gray-900 dark:text-white lya:text-lya-text placeholder:font-normal placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-primary/30"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <motion.a
                        whileTap={{ scale: 0.97 }}
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 md:hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition-colors flex items-center justify-center gap-1.5 no-underline"
                      >
                        <MessageCircle size={15} />
                        WhatsApp
                      </motion.a>

                      {shareUrl && (
                        <>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            type="button"
                            onClick={handleCopyShareLink}
                            title="Copiar enlace oficial"
                            className="px-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200/80 dark:border-emerald-800/50 lya:border-lya-border/40 text-emerald-700 dark:text-emerald-300 lya:text-lya-text font-bold text-xs flex items-center justify-center md:hover:bg-emerald-50 dark:md:hover:bg-gray-800 transition-colors"
                          >
                            {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                          </motion.button>
                          <motion.a
                            whileTap={{ scale: 0.94 }}
                            href={shareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Abrir vista web oficial"
                            className="px-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200/80 dark:border-emerald-800/50 lya:border-lya-border/40 text-emerald-700 dark:text-emerald-300 lya:text-lya-text font-bold text-xs flex items-center justify-center md:hover:bg-emerald-50 dark:md:hover:bg-gray-800 transition-colors no-underline"
                          >
                            <ExternalLink size={14} />
                          </motion.a>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 2. Tarjeta Correo Electrónico (Brevo) */}
                  {onSendEmail && (
                    <form
                      onSubmit={handleEmailSubmit}
                      className="bg-blue-50/60 dark:bg-blue-950/20 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-blue-200/80 dark:border-blue-900/40 lya:border-lya-border/40 space-y-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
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
                        <label
                          htmlFor="shift-email-target"
                          className="block text-[0.65rem] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-1 px-0.5"
                        >
                          Correo destino (ej. contador o dueño)
                        </label>
                        <input
                          id="shift-email-target"
                          type="email"
                          placeholder="contador@ejemplo.com (o vacío = Admins)"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-blue-200 dark:border-blue-800/50 lya:border-lya-border/40 text-xs font-bold text-gray-900 dark:text-white lya:text-lya-text placeholder:font-normal placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>

                      <motion.button
                        whileTap={!isSendingEmail ? { scale: 0.97 } : {}}
                        type="submit"
                        disabled={isSendingEmail}
                        className="w-full py-2.5 px-3 rounded-xl bg-blue-600 md:hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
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
                  )}

                  {/* 3. Tarjeta Impresión Térmica (Solo cuando está activa en Configuración) */}
                  {printerEnabled && onPrint && (
                    <div className="bg-gray-50 dark:bg-gray-950/60 lya:bg-lya-bg rounded-[1.75rem] p-4 border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 space-y-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-gray-900 dark:bg-gray-800 lya:bg-lya-primary text-white flex items-center justify-center shrink-0 shadow-sm">
                          <Printer size={18} />
                        </div>
                        <div>
                          <h4 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-white lya:text-lya-text">
                            Impresora Térmica (80 mm)
                          </h4>
                          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/65">
                            Imprime el comprobante físico del corte
                          </p>
                        </div>
                      </div>

                      <motion.button
                        whileTap={!isPrinting ? { scale: 0.97 } : {}}
                        type="button"
                        onClick={() => onPrint(shift.id)}
                        disabled={isPrinting}
                        className="w-full py-3 px-4 rounded-xl bg-gray-900 md:hover:bg-gray-800 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-primary lya:md:hover:opacity-90 text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {isPrinting ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            Imprimiendo...
                          </>
                        ) : (
                          <>
                            <Printer size={16} />
                            Imprimir Ticket
                          </>
                        )}
                      </motion.button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};