// frontend/src/modules/cash/views/components/ShiftsHistoryTab.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  History,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Banknote,
  Landmark,
  Users,
  Loader2,
  XCircle,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { CustomDatePicker } from '../../../../components/CustomDatePicker';
import { CustomSelectDropdown } from '../../../../components/CustomSelectDropdown';
import { getMexicoTodayYMD, getMexicoDateRangeByPreset } from '../../../../utils/dateUtils';
import {
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
  getDifferenceMeta,
} from '../../utils/shiftFormatters';

const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'this_week', label: 'Esta Semana' },
  { value: 'this_month', label: 'Este Mes' },
  { value: 'last_month', label: 'Mes Anterior' },
  { value: 'custom', label: 'Personalizado...' },
];

export const ShiftsHistoryTab = ({
  shifts = [],
  loading = false,
  onFetchHistory,
  onSelectShift,
}) => {
  const todayYMD = getMexicoTodayYMD();
  const initialRange = useMemo(
    () => getMexicoDateRangeByPreset('this_month', { capMonthToToday: true }),
    []
  );

  const [timeRange, setTimeRange] = useState('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(todayYMD);
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'BALANCED' | 'SHORTAGE' | 'SURPLUS'

  useEffect(() => {
    if (timeRange === 'all') {
      onFetchHistory({});
    } else {
      onFetchHistory({ startDate, endDate });
    }
  }, [timeRange, startDate, endDate, onFetchHistory]);

  const handleRangeChange = (val) => {
    setTimeRange(val);
    if (val === 'all') return;

    if (val === 'custom') {
      // Garantiza que los pickers siempre estén precargados al abrir Personalizado
      if (!startDate || !endDate) {
        const fallback = getMexicoDateRangeByPreset('this_month', { capMonthToToday: true });
        setStartDate(fallback.startDate);
        setEndDate(todayYMD);
      }
      return;
    }

    const range = getMexicoDateRangeByPreset(val, { capMonthToToday: true });
    const clampedEnd = range.endDate > todayYMD ? todayYMD : range.endDate;
    setStartDate(range.startDate);
    setEndDate(clampedEnd);
  };

  const filteredShifts = useMemo(() => {
    if (statusFilter === 'ALL') return shifts;
    return shifts.filter((s) => getDifferenceMeta(s.difference).status === statusFilter);
  }, [shifts, statusFilter]);

  const periodStats = useMemo(() => {
    return shifts.reduce(
      (acc, s) => {
        const meta = getDifferenceMeta(s.difference);
        acc.totalCount += 1;
        if (meta.status === 'BALANCED') acc.balanced += 1;
        if (meta.status === 'SHORTAGE') acc.shortages += 1;
        if (meta.status === 'SURPLUS') acc.surpluses += 1;
        acc.countedCash += Number(s.countedAmount || 0);
        acc.transfers += Number(s.transferTotal || 0);
        acc.netDiff += Number(s.difference || 0);
        return acc;
      },
      { totalCount: 0, balanced: 0, shortages: 0, surpluses: 0, countedCash: 0, transfers: 0, netDiff: 0 }
    );
  }, [shifts]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex-1 flex flex-col min-h-0 space-y-5"
    >
      {/* Filtros por periodo (dropdown unificado) y semáforo */}
      <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface p-4 rounded-[2rem] border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4 shrink-0 relative z-20">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 rounded-xl p-1 shadow-inner w-full xl:w-auto">
          <CustomSelectDropdown
            value={timeRange}
            onChange={handleRangeChange}
            icon={CalendarIcon}
            options={DATE_RANGE_OPTIONS}
            className="w-full sm:w-[195px]"
            buttonClassName="!bg-transparent !border-transparent !shadow-none !ring-0 !px-3 !py-1.5 !rounded-lg !text-sm !text-gray-700 dark:!text-gray-200 lya:!text-lya-text"
          />

          <AnimatePresence>
            {timeRange === 'custom' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex flex-col sm:flex-row items-center mt-2 sm:mt-0 pb-2 sm:pb-0 px-2 sm:px-0 gap-2 sm:gap-0"
              >
                <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 lya:bg-lya-border/40 mx-2 hidden sm:block" />

                <CustomDatePicker
                  value={startDate}
                  max={endDate || todayYMD}
                  rangeStart={startDate}
                  rangeEnd={endDate}
                  onChange={(val) => {
                    if (val) setStartDate(val);
                  }}
                  allowClear={false}
                  showIcon={false}
                  align="left"
                  className="w-full sm:w-[122px]"
                  buttonClassName="!py-1.5 !px-2.5 !text-xs !rounded-lg !justify-center !bg-white dark:!bg-gray-700 lya:!bg-lya-surface !border-gray-200 dark:!border-gray-600 lya:!border-lya-border/40"
                />

                <span className="text-gray-300 dark:text-gray-600 mx-2 hidden sm:block">-</span>

                <CustomDatePicker
                  value={endDate}
                  min={startDate}
                  max={todayYMD}
                  rangeStart={startDate}
                  rangeEnd={endDate}
                  onChange={(val) => {
                    if (val) setEndDate(val);
                  }}
                  allowClear={false}
                  showIcon={false}
                  align="right"
                  className="w-full sm:w-[122px]"
                  buttonClassName="!py-1.5 !px-2.5 !text-xs !rounded-lg !justify-center !bg-white dark:!bg-gray-700 lya:!bg-lya-surface !border-gray-200 dark:!border-gray-600 lya:!border-lya-border/40"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Filtro Semáforo */}
        <div className="flex bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/30 overflow-x-auto">
          {[
            { id: 'ALL', label: `Todos (${periodStats.totalCount})` },
            { id: 'BALANCED', label: `Cuadrados (${periodStats.balanced})` },
            { id: 'SHORTAGE', label: `Faltantes (${periodStats.shortages})` },
            { id: 'SURPLUS', label: `Sobrantes (${periodStats.surpluses})` },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap transition-all ${
                statusFilter === opt.id
                  ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-text shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs del rango de cortes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
        <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[1.75rem] p-4 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
            <History size={13} className="text-orange-500" /> Cortes en Periodo
          </p>
          <p className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text mt-1">
            {periodStats.totalCount}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[1.75rem] p-4 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
            <Banknote size={13} className="text-emerald-500" /> Efectivo Contado
          </p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 lya:text-[#03543F] mt-1 tabular-nums">
            {formatMXN(periodStats.countedCash)}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[1.75rem] p-4 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
            <Landmark size={13} className="text-blue-500" /> Transferencias
          </p>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {formatMXN(periodStats.transfers)}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[1.75rem] p-4 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
            <AlertTriangle size={13} className="text-amber-500" /> Diferencia Neta
          </p>
          <p
            className={`text-2xl font-black mt-1 tabular-nums ${
              getDifferenceMeta(periodStats.netDiff).textClass
            }`}
          >
            {getDifferenceMeta(periodStats.netDiff).signedText}
          </p>
        </div>
      </div>

      {/* Tabla de Historial de Cortes (Fila clickeable + botón único de Auditoría) */}
      <div className="flex-1 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm flex flex-col overflow-hidden min-h-[280px]">
        <div className="overflow-auto custom-scrollbar flex-1">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead className="bg-gray-100 dark:bg-gray-950 lya:bg-lya-bg sticky top-0 z-10 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/30">
              <tr>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-gray-400">Folio / Horario</th>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-gray-400">Responsables</th>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-right text-gray-400">Esperado / Contado</th>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-center text-gray-400">Resultado</th>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-right text-gray-400">Transferencias</th>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-center text-gray-400">Cancel.</th>
                <th className="p-4 text-[11px] font-black uppercase tracking-wider text-center text-gray-400">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800 lya:divide-lya-border/15">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-16 text-center text-gray-400 font-bold">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={18} className="animate-spin text-orange-500" />
                      Cargando historial de cortes...
                    </span>
                  </td>
                </tr>
              ) : filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-16 text-center text-gray-400 font-semibold">
                    No hay cortes cerrados en el periodo seleccionado.
                  </td>
                </tr>
              ) : (
                filteredShifts.map((shift) => {
                  const diffMeta = getDifferenceMeta(shift.difference);
                  const participantCount = Array.isArray(shift.auditSnapshot?.byUser)
                    ? shift.auditSnapshot.byUser.length
                    : 0;

                  return (
                    <tr
                      key={shift.id}
                      onClick={() => onSelectShift(shift)}
                      className="cursor-pointer md:hover:bg-gray-50/80 dark:md:hover:bg-gray-800/40 lya:md:hover:bg-lya-bg/50 transition-colors"
                    >
                      <td className="p-4">
                        <p className="font-mono text-xs font-black text-gray-900 dark:text-white lya:text-lya-text">
                          {shift.folio}
                        </p>
                        <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mt-0.5">
                          Inició: {formatMexicoDateTime(shift.openedAt)}
                        </p>
                        <p className="text-[11px] font-semibold text-gray-400 dark:text-gray-500">
                          Cerró: {formatMexicoDateTime(shift.closedAt)}
                        </p>
                      </td>

                      <td className="p-4 text-xs">
                        <p className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">
                          Abrió: <span className="font-black">{getUserShortName(shift.opener)}</span>
                        </p>
                        <p className="font-semibold text-gray-500 dark:text-gray-400">
                          Cerró: {getUserShortName(shift.closer)}
                        </p>
                        {participantCount > 1 && (
                          <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300">
                            <Users size={10} /> {participantCount} cajeros cobraron
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-right text-xs tabular-nums">
                        <p className="font-semibold text-gray-500 dark:text-gray-400">
                          Esp: <b>{formatMXN(shift.expectedCash)}</b>
                        </p>
                        <p className="text-sm font-black text-gray-900 dark:text-white lya:text-lya-text">
                          Cont: {formatMXN(shift.countedAmount)}
                        </p>
                      </td>

                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black border tabular-nums ${diffMeta.badgeClass}`}
                        >
                          {diffMeta.status === 'BALANCED' ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <AlertTriangle size={13} />
                          )}
                          {diffMeta.label} {diffMeta.status !== 'BALANCED' ? diffMeta.signedText : ''}
                        </span>
                      </td>

                      <td className="p-4 text-right text-xs tabular-nums">
                        <p className="text-sm font-black text-blue-600 dark:text-blue-400">
                          {formatMXN(shift.transferTotal)}
                        </p>
                        <p className="text-[10px] font-semibold text-gray-400">
                          Caf: {formatMXN(shift.transferCafeteriaTotal)} · Pas: {formatMXN(shift.transferPasteleriaTotal)}
                        </p>
                      </td>

                      <td className="p-4 text-center text-xs">
                        {Number(shift.cancelledCount || 0) > 0 || Number(shift.refundsCount || 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 font-black text-[11px]">
                            <XCircle size={12} />
                            {(shift.cancelledCount || 0) + (shift.refundsCount || 0)}
                          </span>
                        ) : (
                          <span className="text-gray-400 font-bold">0</span>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectShift(shift);
                          }}
                          title="Ver auditoría, PDF, WhatsApp, correo e impresión"
                          className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 lya:bg-lya-primary/15 text-orange-600 dark:text-orange-400 lya:text-lya-primary md:hover:bg-orange-100 transition-colors"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};