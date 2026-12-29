// frontend/src/modules/cash/views/components/EmployeeBlindShiftView.jsx
import React from 'react';
import { motion } from 'framer-motion';
import {
  Wallet,
  Lock,
  LockOpen,
  Clock,
  Banknote,
  ShieldCheck,
  Users,
  PauseCircle,
  Undo2,
  Loader2,
} from 'lucide-react';
import {
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
} from '../../utils/shiftFormatters';
import {
  keepMeridiemTogether,
  formatMexicoTimeShort,
} from '../../utils/cashMovementsUtils';

export const EmployeeBlindShiftView = ({
  currentShift,
  closingShifts = [],
  isShiftActionBusy = false,
  startingClose = false,
  cancellingClose = false,
  onOpenShiftModal,
  onStartCloseCurrentShift,
  onResumeClosingShift,
  onCancelBlindClose,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="h-full w-full flex-1 flex flex-col bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 overflow-y-auto custom-scrollbar"
    >
      {/* Header Empleado */}
      <header className="flex items-center space-x-4 mb-6 bg-white dark:bg-gray-900 lya:bg-lya-surface p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0">
        <div className="bg-orange-500 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md">
          <Wallet size={28} />
        </div>
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight">
            Turno de Caja
          </h1>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
            Apertura de turno, relevo inmediato y corte definitivo con arqueo ciego
          </p>
        </div>
      </header>

      {/* Contenido principal Empleado: Turno Operativo + Cortes en Conteo */}
      <div className="flex-1 flex flex-col items-center justify-center py-2 gap-5 w-full max-w-2xl mx-auto">
        {!currentShift ? (
          <div className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] p-7 sm:p-8 shadow-xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 text-center space-y-5">
            <div className="w-20 h-20 mx-auto rounded-[1.75rem] bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              {closingShifts.length > 0 ? <LockOpen size={38} /> : <Lock size={38} />}
            </div>
            <div>
              <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text">
                {closingShifts.length > 0 ? 'Caja lista para relevo' : 'Caja Cerrada'}
              </h2>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 mt-2 leading-relaxed">
                {closingShifts.length > 0
                  ? 'El turno anterior ya quedó congelado en conteo. Abre tu turno con tu fondo inicial para cobrar en Cafetería y Pastelería sin afectar el conteo anterior.'
                  : 'Aún no hay un turno abierto. Registra tu fondo inicial para habilitar cobros, abonos y liquidaciones en Cafetería y Pastelería.'}
              </p>
            </div>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onOpenShiftModal}
              className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-emerald-600 md:hover:bg-emerald-700 lya:bg-lya-primary shadow-lg shadow-emerald-600/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2"
            >
              <LockOpen size={19} />
              {closingShifts.length > 0 ? 'Abrir nuevo turno' : 'Abrir Turno de Caja'}
            </motion.button>
          </div>
        ) : (
          <div className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] p-7 sm:p-8 shadow-xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/20">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <LockOpen size={28} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Turno Activo
                    </span>
                    <span className="text-xs font-mono font-black text-gray-400">
                      {currentShift.folio}
                    </span>
                  </div>
                  <h2 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text mt-1">
                    Titular: {getUserShortName(currentShift.opener)}
                  </h2>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="bg-gray-50 dark:bg-gray-950/70 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                  <Clock size={12} /> Apertura
                </p>
                <p className="text-[13px] font-black text-gray-900 dark:text-white lya:text-lya-text mt-1 leading-snug">
                  {keepMeridiemTogether(formatMexicoDateTime(currentShift.openedAt))}
                </p>
              </div>

              <div className="bg-gray-50 dark:bg-gray-950/70 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                  <Banknote size={12} /> Fondo Inicial
                </p>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 lya:text-[#03543F] mt-0.5 tabular-nums">
                  {formatMXN(currentShift.openingAmount)}
                </p>
              </div>

              <div className="bg-gray-50 dark:bg-gray-950/70 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                  <ShieldCheck size={12} /> Operaciones
                </p>
                <p className="text-lg font-black text-gray-900 dark:text-white lya:text-lya-text mt-0.5">
                  {currentShift.movementCount || 0} registradas
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 lya:bg-lya-bg border border-indigo-100 dark:border-indigo-900/40 lya:border-lya-border/30 flex items-start gap-3 text-xs font-semibold text-indigo-800 dark:text-indigo-200 lya:text-lya-text/80">
              <Users size={18} className="shrink-0 text-indigo-500 lya:text-lya-primary mt-0.5" />
              <span>
                Todos los cobros de Cafetería y Pastelería entran a este turno. Al iniciar tu corte, este turno quedará <b>congelado</b> para que cuentes tranquilo mientras el siguiente cajero puede abrir su relevo al instante.
              </span>
            </div>

            {currentShift.canClose ? (
              <motion.button
                whileTap={!isShiftActionBusy ? { scale: 0.98 } : {}}
                type="button"
                disabled={isShiftActionBusy}
                onClick={onStartCloseCurrentShift}
                className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary shadow-lg shadow-orange-500/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {startingClose ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Congelando turno...
                  </>
                ) : (
                  <>
                    <Lock size={18} />
                    Cerrar Turno y Hacer Corte (Arqueo Ciego)
                  </>
                )}
              </motion.button>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-center text-xs font-bold text-amber-800 dark:text-amber-300">
                Solo <b>{getUserShortName(currentShift.opener)}</b> o un <b>Administrador</b> pueden cerrar este turno. Puedes seguir cobrando normalmente.
              </div>
            )}
          </div>
        )}

        {/* TARJETAS DE CORTES CONGELADOS EN CONTEO (CLOSING) */}
        {closingShifts.length > 0 && (
          <div className="w-full space-y-3">
            <p className="text-[11px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 px-2 flex items-center gap-1.5">
              <PauseCircle size={14} /> Cortes en Conteo Pendientes ({closingShifts.length})
            </p>

            {closingShifts.map((cShift) => {
              const ownerName = getUserShortName(cShift.opener);
              const starterName = getUserShortName(cShift.closingStarter || cShift.opener);
              const isDifferentCloser = Boolean(
                cShift.closingStartedBy && cShift.closingStartedBy !== cShift.openedBy
              );
              const closingSince = formatMexicoTimeShort(
                cShift.closingStartedAt || cShift.openedAt
              );

              return (
                <div
                  key={cShift.id}
                  className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-5 sm:p-6 shadow-md border border-amber-300/80 dark:border-amber-700/60 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-500 text-white">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        En Conteo
                      </span>
                      <span className="text-xs font-mono font-black text-gray-800 dark:text-gray-200 lya:text-lya-text">
                        {cShift.folio}
                      </span>
                      {closingSince && (
                        <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 flex items-center gap-1">
                          · <Clock size={11} /> Desde {closingSince}
                        </span>
                      )}
                    </div>

                    {cShift.canManageClosing && cShift.hasDraftCount && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                        Borrador: {cShift.draftPieces} pzas
                        {cShift.draftCountedAmount !== null
                          ? ` (${formatMXN(cShift.draftCountedAmount)})`
                          : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-gray-700 dark:text-gray-200 lya:text-lya-text/80">
                    <span>
                      Titular: <b className="text-gray-900 dark:text-white lya:text-lya-text">{ownerName}</b>
                    </span>
                    {isDifferentCloser && (
                      <>
                        <span className="text-gray-300 dark:text-gray-700">•</span>
                        <span>
                          Contando: <b className="text-gray-900 dark:text-white lya:text-lya-text">{starterName}</b>
                        </span>
                      </>
                    )}
                    {cShift.canManageClosing && (
                      <>
                        <span className="text-gray-300 dark:text-gray-700">•</span>
                        <span>
                          Fondo: <b className="text-emerald-600 dark:text-emerald-400">{formatMXN(cShift.openingAmount)}</b>
                        </span>
                        <span className="text-gray-300 dark:text-gray-700">•</span>
                        <span>{cShift.movementCount || 0} mov.</span>
                      </>
                    )}
                  </div>

                  {cShift.canManageClosing ? (
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-0.5">
                      {cShift.canCancelClosing && (
                        <motion.button
                          whileTap={!isShiftActionBusy ? { scale: 0.98 } : {}}
                          type="button"
                          disabled={isShiftActionBusy}
                          onClick={() => onCancelBlindClose(cShift.id)}
                          className="sm:flex-1 py-3.5 px-4 rounded-2xl font-bold text-xs bg-amber-50 dark:bg-gray-800 lya:bg-lya-bg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 md:hover:bg-amber-100/80 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                        >
                          {cancellingClose ? (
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
                        </motion.button>
                      )}

                      <motion.button
                        whileTap={!isShiftActionBusy ? { scale: 0.98 } : {}}
                        type="button"
                        disabled={isShiftActionBusy}
                        onClick={() => onResumeClosingShift(cShift)}
                        className="sm:flex-[1.6] py-3.5 px-5 rounded-2xl font-black text-xs uppercase tracking-wider text-white bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {startingClose ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            Abriendo conteo...
                          </>
                        ) : (
                          <>
                            <Lock size={16} />
                            {cShift.hasDraftCount ? 'Retomar Conteo Guardado' : 'Continuar Conteo'}
                          </>
                        )}
                      </motion.button>
                    </div>
                  ) : (
                    <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/40 rounded-xl px-3.5 py-2.5">
                      Solo <b>{starterName}</b> o un Administrador pueden finalizar este corte.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
};