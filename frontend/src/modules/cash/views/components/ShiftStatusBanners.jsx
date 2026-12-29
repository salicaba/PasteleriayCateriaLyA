// frontend/src/modules/cash/views/components/ShiftStatusBanners.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { Lock, LockOpen, Clock, Undo2, Loader2 } from 'lucide-react';
import {
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
} from '../../utils/shiftFormatters';
import {
  keepMeridiemTogether,
  formatMexicoTimeShort,
} from '../../utils/cashMovementsUtils';

export const ShiftStatusBanners = ({
  currentShift,
  closingShifts = [],
  isShiftActionBusy = false,
  startingClose = false,
  cancellingClose = false,
  maskMoney = (v) => v,
  onOpenShiftModal,
  onStartCloseCurrentShift,
  onResumeClosingShift,
  onCancelBlindClose,
}) => {
  return (
    <>
      {/* BARRA NEO-BENTO DE TURNO ACTIVO (OPEN / SIN TURNO OPEN) */}
      <div
        className={`${closingShifts.length > 0 ? 'mb-3' : 'mb-5'} px-5 py-3.5 rounded-[1.75rem] border shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0 ${
          !currentShift
            ? 'bg-amber-50/80 dark:bg-gray-900 lya:bg-lya-surface border-amber-200/80 dark:border-amber-700/60 lya:border-amber-300'
            : 'bg-emerald-50/70 dark:bg-gray-900 lya:bg-lya-surface border-emerald-200/80 dark:border-emerald-800/60 lya:border-lya-primary/30'
        }`}
      >
        {currentShift ? (
          <>
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-black uppercase tracking-wider bg-emerald-600 text-white">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Turno Abierto
              </span>
              <span className="font-mono font-black text-gray-800 dark:text-white lya:text-lya-text">
                {currentShift.folio}
              </span>
              <span className="text-gray-300 dark:text-gray-700">•</span>
              <span className="font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text">
                Abrió: <b>{getUserShortName(currentShift.opener)}</b> ({keepMeridiemTogether(formatMexicoDateTime(currentShift.openedAt))})
              </span>
              <span className="text-gray-300 dark:text-gray-700">•</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300 lya:text-[#03543F]">
                Fondo: <b>{maskMoney(formatMXN(currentShift.openingAmount))}</b>
              </span>
              <span className="text-gray-300 dark:text-gray-700">•</span>
              <span className="font-bold text-gray-500 dark:text-gray-400">
                {currentShift.movementCount || 0} mov.
              </span>
            </div>

            {currentShift.canClose ? (
              <motion.button
                whileTap={!isShiftActionBusy ? { scale: 0.96 } : {}}
                type="button"
                disabled={isShiftActionBusy}
                onClick={onStartCloseCurrentShift}
                className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 shrink-0 disabled:opacity-60"
              >
                {startingClose ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Congelando...
                  </>
                ) : (
                  <>
                    <Lock size={14} />
                    Cerrar Turno (Arqueo Ciego)
                  </>
                )}
              </motion.button>
            ) : (
              <span className="self-start md:self-auto px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-[11px] font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/70 shrink-0">
                Solo {getUserShortName(currentShift.opener)} o Admin puede cerrar
              </span>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 text-xs font-bold text-amber-800 dark:text-amber-300 lya:text-lya-text">
              <LockOpen size={16} className="text-amber-600 shrink-0" />
              <span>
                {closingShifts.length > 0 ? (
                  <>
                    <b>Caja lista para relevo:</b> El turno anterior está congelado en conteo. Puedes abrir un nuevo turno ahora para cobrar sin esperar.
                  </>
                ) : (
                  <>
                    <b>Caja cerrada:</b> Abre un turno con tu fondo inicial para registrar cobros, abonos o devoluciones.
                  </>
                )}
              </span>
            </div>

            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={onOpenShiftModal}
              className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-emerald-600 md:hover:bg-emerald-700 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 shrink-0"
            >
              <LockOpen size={14} />
              {closingShifts.length > 0 ? 'Abrir Relevo' : 'Abrir Turno'}
            </motion.button>
          </>
        )}
      </div>

      {/* BARRA(S) DE CORTES CONGELADOS PENDIENTES DE CONTEO (CLOSING) */}
      {closingShifts.length > 0 && (
        <div className="mb-5 space-y-2 shrink-0">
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
                className="px-5 py-3 rounded-[1.5rem] bg-amber-50/90 dark:bg-gray-900 lya:bg-amber-50 border border-amber-300/90 dark:border-amber-700/60 lya:border-amber-400 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-black uppercase tracking-wider bg-amber-500 text-white">
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    En Conteo
                  </span>
                  <span className="font-mono font-black text-gray-800 dark:text-white lya:text-lya-text">
                    {cShift.folio}
                  </span>
                  {closingSince && (
                    <>
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span className="font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <Clock size={12} /> Desde {closingSince}
                      </span>
                    </>
                  )}
                  <span className="text-gray-300 dark:text-gray-700">•</span>
                  <span className="font-bold text-amber-900 dark:text-amber-200 lya:text-lya-text">
                    Titular: <b>{ownerName}</b>
                  </span>
                  {isDifferentCloser && (
                    <>
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span className="font-bold text-amber-900 dark:text-amber-200 lya:text-lya-text">
                        Contando: <b>{starterName}</b>
                      </span>
                    </>
                  )}
                  {cShift.canManageClosing && (
                    <>
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span className="font-bold text-gray-600 dark:text-gray-300">
                        Fondo: <b>{maskMoney(formatMXN(cShift.openingAmount))}</b> · {cShift.movementCount || 0} mov.
                      </span>
                      {cShift.hasDraftCount && (
                        <>
                          <span className="text-gray-300 dark:text-gray-700">•</span>
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-black text-[11px]">
                            Borrador: {cShift.draftPieces} pzas
                            {cShift.draftCountedAmount !== null
                              ? ` (${maskMoney(formatMXN(cShift.draftCountedAmount))})`
                              : ''}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>

                {cShift.canManageClosing ? (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cShift.canCancelClosing && (
                      <motion.button
                        whileTap={!isShiftActionBusy ? { scale: 0.96 } : {}}
                        type="button"
                        disabled={isShiftActionBusy}
                        onClick={() => onCancelBlindClose(cShift.id)}
                        className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-800 lya:bg-lya-surface border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        {cancellingClose ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            Cancelando...
                          </>
                        ) : (
                          <>
                            <Undo2 size={14} />
                            Cancelar Corte
                          </>
                        )}
                      </motion.button>
                    )}

                    <motion.button
                      whileTap={!isShiftActionBusy ? { scale: 0.96 } : {}}
                      type="button"
                      disabled={isShiftActionBusy}
                      onClick={() => onResumeClosingShift(cShift)}
                      className="px-4 py-2 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 disabled:opacity-60"
                    >
                      {startingClose ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Abriendo...
                        </>
                      ) : (
                        <>
                          <Lock size={14} />
                          {cShift.hasDraftCount ? 'Retomar Conteo' : 'Continuar Corte'}
                        </>
                      )}
                    </motion.button>
                  </div>
                ) : (
                  <span className="self-start md:self-auto px-3 py-1.5 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 text-[11px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                    Solo {starterName} o Admin puede finalizar
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};