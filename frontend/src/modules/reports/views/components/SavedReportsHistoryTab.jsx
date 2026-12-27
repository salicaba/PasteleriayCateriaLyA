// frontend/src/modules/reports/views/components/SavedReportsHistoryTab.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Archive,
  Search,
  Eye,
  Trash2,
  Loader2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Plus,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { CustomDatePicker } from '../../../../components/CustomDatePicker';
import { CustomSelectDropdown } from '../../../../components/CustomSelectDropdown';
import { getMexicoTodayYMD, getMexicoDateRangeByPreset } from '../../../../utils/dateUtils';
import {
  formatReportMoney,
  formatMexicoReportDateTime,
} from '../../utils/reportExports';

const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'this_week', label: 'Esta Semana' },
  { value: 'this_month', label: 'Este Mes' },
  { value: 'last_month', label: 'Mes Anterior' },
  { value: 'custom', label: 'Personalizado...' },
];

export const SavedReportsHistoryTab = ({
  reports = [],
  loading = false,
  deletingReportId = null,
  onFetchReports,
  onOpenDetail,
  onDeleteReport,
  onOpenSaveModal,
}) => {
  const todayYMD = getMexicoTodayYMD();
  const initialRange = useMemo(
    () => getMexicoDateRangeByPreset('this_month', { capMonthToToday: true }),
    []
  );

  const [timeRange, setTimeRange] = useState('all');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(todayYMD);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteReport, setConfirmDeleteReport] = useState(null);

  useEffect(() => {
    if (timeRange === 'all') {
      onFetchReports({});
    } else {
      onFetchReports({ startDate, endDate });
    }
  }, [timeRange, startDate, endDate, onFetchReports]);

  const handleRangeChange = (val) => {
    setTimeRange(val);
    if (val === 'all') return;

    if (val === 'custom') {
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

  const filteredReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        String(r.title || '').toLowerCase().includes(q) ||
        String(r.folio || '').toLowerCase().includes(q) ||
        String(r.periodLabel || '').toLowerCase().includes(q)
    );
  }, [reports, searchTerm]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteReport?.id) return;
    const ok = await onDeleteReport(confirmDeleteReport.id);
    if (ok) setConfirmDeleteReport(null);
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex-1 flex flex-col min-h-0 space-y-5"
      >
        {/* Barra de Filtros (dropdown unificado) y Búsqueda */}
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

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nombre o periodo..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-xs font-bold text-gray-800 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-orange-500/30 lya:focus:ring-lya-primary/30"
              />
            </div>

            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={onOpenSaveModal}
              className="px-4 py-2.5 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0"
            >
              <Plus size={15} />
              <span className="hidden sm:inline">Archivar Actual</span>
            </motion.button>
          </div>
        </div>

        {/* Tabla de Reportes Guardados (Fila clickeable + Ver y Eliminar) */}
        <div className="flex-1 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shadow-sm flex flex-col overflow-hidden min-h-[300px]">
          <div className="overflow-auto custom-scrollbar flex-1">
            <table className="w-full text-left border-collapse min-w-[860px]">
              <thead className="bg-gray-100 dark:bg-gray-950 lya:bg-lya-bg sticky top-0 z-10 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/30">
                <tr>
                  <th className="p-4 text-[11px] font-black uppercase tracking-wider text-gray-400">Reporte / Periodo</th>
                  <th className="p-4 text-[11px] font-black uppercase tracking-wider text-gray-400">Archivado</th>
                  <th className="p-4 text-[11px] font-black uppercase tracking-wider text-right text-gray-400">Ingresos</th>
                  <th className="p-4 text-[11px] font-black uppercase tracking-wider text-right text-gray-400">Gastos + Merm.</th>
                  <th className="p-4 text-[11px] font-black uppercase tracking-wider text-right text-gray-400">Utilidad Neta</th>
                  <th className="p-4 text-[11px] font-black uppercase tracking-wider text-center text-gray-400">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 lya:divide-lya-border/15">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="py-16 text-center text-gray-400 font-bold">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 size={18} className="animate-spin text-orange-500" />
                        Cargando reportes archivados...
                      </span>
                    </td>
                  </tr>
                ) : filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-16 text-center px-6">
                      <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                        <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-400 flex items-center justify-center mb-3">
                          <Archive size={26} />
                        </div>
                        <p className="text-sm font-black text-gray-700 dark:text-gray-200 lya:text-lya-text">
                          No hay reportes guardados en este periodo
                        </p>
                        <p className="text-xs font-medium text-gray-400 mt-1">
                          Usa «Archivar Actual» para guardar un cierre mensual, semanal o de temporada y poder compartirlo o consultarlo después.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((report) => {
                    const netProfit = Number(report.netProfit || 0);
                    const totalCosts = (Number(report.totalOpex) || 0) + (Number(report.totalMermas) || 0);
                    const creatorName = report.creator?.fullName || report.creator?.username || 'Administrador';
                    const isDeleting = deletingReportId === report.id;

                    return (
                      <tr
                        key={report.id}
                        onClick={() => onOpenDetail(report)}
                        className="cursor-pointer md:hover:bg-gray-50/80 dark:md:hover:bg-gray-800/40 lya:md:hover:bg-lya-bg/50 transition-colors"
                      >
                        <td className="p-4">
                          <p className="text-sm font-black text-gray-900 dark:text-white lya:text-lya-text">
                            {report.title}
                          </p>
                          <p className="text-[11px] font-bold text-orange-600 dark:text-orange-400 lya:text-lya-primary mt-0.5">
                            {report.periodLabel}
                          </p>
                          <p className="font-mono text-[10px] font-bold text-gray-400 mt-0.5">
                            {report.folio}
                          </p>
                        </td>

                        <td className="p-4 text-xs">
                          <p className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">
                            {creatorName}
                          </p>
                          <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
                            {formatMexicoReportDateTime(report.createdAt)}
                          </p>
                        </td>

                        <td className="p-4 text-right text-sm font-black text-emerald-600 dark:text-emerald-400 lya:text-[#03543F] tabular-nums">
                          {formatReportMoney(report.totalIncome)}
                        </td>

                        <td className="p-4 text-right text-xs tabular-nums">
                          <p className="font-black text-red-600 dark:text-red-400">
                            {formatReportMoney(totalCosts)}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-400">
                            OPEX: {formatReportMoney(report.totalOpex)} · Merm: {formatReportMoney(report.totalMermas)}
                          </p>
                        </td>

                        <td className="p-4 text-right">
                          <span
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-black tabular-nums border ${
                              netProfit >= 0
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                            }`}
                          >
                            {netProfit >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                            {formatReportMoney(netProfit)}
                          </span>
                        </td>

                        <td className="p-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenDetail(report);
                              }}
                              title="Ver detalle, PDF, Excel, WhatsApp y Correo"
                              className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 lya:bg-lya-primary/15 text-orange-600 dark:text-orange-400 lya:text-lya-primary md:hover:bg-orange-100 transition-colors"
                            >
                              <Eye size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteReport(report);
                              }}
                              disabled={isDeleting}
                              title="Eliminar reporte archivado"
                              className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 md:hover:bg-red-50 md:hover:text-red-600 dark:md:hover:bg-red-900/20 dark:md:hover:text-red-400 transition-colors disabled:opacity-50"
                            >
                              {isDeleting ? (
                                <Loader2 size={17} className="animate-spin" />
                              ) : (
                                <Trash2 size={17} />
                              )}
                            </button>
                          </div>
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

      {/* Modal de confirmación para eliminar reporte guardado */}
      <AnimatePresence>
        {confirmDeleteReport && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="w-full max-w-md bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-6 shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h4 className="text-base font-black text-gray-900 dark:text-white lya:text-lya-text">
                    ¿Eliminar reporte guardado?
                  </h4>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Esta acción solo borra el archivo guardado; tus ventas reales no se modifican.
                  </p>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-gray-800/60 lya:bg-lya-bg rounded-xl p-3 text-xs">
                <p className="font-black text-gray-900 dark:text-white lya:text-lya-text">
                  {confirmDeleteReport.title}
                </p>
                <p className="text-gray-500 dark:text-gray-400 mt-0.5">
                  {confirmDeleteReport.periodLabel} · {confirmDeleteReport.folio}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteReport(null)}
                  disabled={Boolean(deletingReportId)}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={Boolean(deletingReportId)}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase bg-red-600 md:hover:bg-red-700 text-white flex items-center gap-1.5 disabled:opacity-60"
                >
                  {deletingReportId ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Eliminar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};