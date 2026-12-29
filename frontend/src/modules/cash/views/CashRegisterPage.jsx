// src/modules/cash/views/CashRegisterPage.jsx
import React, { useState, useMemo, useEffect } from 'react';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import {
  Calculator,
  Loader2,
  Wallet,
  History,
  Eye,
  EyeOff,
  Users,
  Lock,
} from 'lucide-react';
import { useCashController } from '../controllers/useCashController';
import { useShiftController } from '../controllers/useShiftController';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import { CustomDatePicker } from '../../../components/CustomDatePicker';
import { getMexicoTodayYMD } from '../../../utils/dateUtils';
import {
  normalizeScanCode,
  isHistoricalBarcode,
  computePaymentStats,
  groupTransactionsToMovements,
  filterGroupedMovements,
  computeHistoricalSummary,
} from '../utils/cashMovementsUtils';
import { QuickOpenShiftModal } from './components/QuickOpenShiftModal';
import { BlindCloseShiftModal } from './components/BlindCloseShiftModal';
import { ShiftAuditModal } from './components/ShiftAuditModal';
import { ShiftsHistoryTab } from './components/ShiftsHistoryTab';
import { EmployeeBlindShiftView } from './components/EmployeeBlindShiftView';
import { ShiftStatusBanners } from './components/ShiftStatusBanners';
import { CashKpisBar } from './components/CashKpisBar';
import { CashMovementsSection } from './components/CashMovementsSection';

export const CashRegisterPage = ({ user }) => {
  const isAdmin = user?.role === 'Administrador';

  // Controlador de Turnos, Cortes y Switch en tiempo real
  const {
    currentShift,
    closingShifts,
    loadingShift,
    submittingShift,
    startingClose,
    savingDraft,
    cancellingClose,
    employeeCashViewEnabled,
    togglingEmployeeCashView,
    shiftsHistory,
    loadingHistory,
    auditDetail,
    setAuditDetail,
    loadingAudit,
    printerEnabled,
    ownerWhatsapp,
    printingShiftId,
    sendingEmailShiftId,
    refreshCurrentShift,
    toggleEmployeeCashView,
    startCloseShift,
    saveDraftCount,
    cancelCloseShift,
    closeShift,
    fetchShiftsHistory,
    fetchShiftAuditDetail,
    printShiftTicket,
    sendShiftByEmail,
  } = useShiftController(user);

  const canViewMovements = isAdmin || employeeCashViewEnabled;

  // Controlador de Movimientos (se activa/desactiva al instante según el switch)
  const {
    transactions,
    loading,
    searchingHistory,
    historicalQuery,
    setHistoricalQuery,
    clearHistoricalSearch,
    selectedDate,
    setSelectedDate,
    resumen,
    handleCancelTransaction,
    handleRestoreTransaction,
    confirmModal,
    closeConfirmModal,
    executeConfirmAction,
  } = useCashController(user, { enabled: canViewMovements });

  const [activeSubTab, setActiveSubTab] = useState('operacion'); // 'operacion' | 'cortes'
  const [filterSource, setFilterSource] = useState('ALL');
  const [showModDetails, setShowModDetails] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [hideAmounts, setHideAmounts] = useState(() => {
    try {
      return localStorage.getItem('lya_cash_hide_amounts') === 'true';
    } catch {
      return false;
    }
  });

  const toggleHideAmounts = () => {
    setHideAmounts((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lya_cash_hide_amounts', String(next));
      } catch {}
      return next;
    });
  };

  const maskMoney = (formattedValue) => (hideAmounts ? '$••••' : formattedValue);

  // Modales de turno
  const [isOpenShiftModalVisible, setIsOpenShiftModalVisible] = useState(false);
  const [activeClosingShiftId, setActiveClosingShiftId] = useState(null);
  const [justClosedShift, setJustClosedShift] = useState(null);
  const [selectedHistoryShift, setSelectedHistoryShift] = useState(null);

  const isShiftActionBusy = startingClose || savingDraft || cancellingClose || submittingShift;

  const activeClosingShift = useMemo(() => {
    if (!activeClosingShiftId) return null;
    return closingShifts.find((s) => s.id === activeClosingShiftId) || null;
  }, [activeClosingShiftId, closingShifts]);

  // Si un Admin apaga el switch en vivo, limpiamos búsqueda local del empleado al instante
  useEffect(() => {
    if (!canViewMovements) {
      setSearchTerm('');
      setFilterSource('ALL');
    }
  }, [canViewMovements]);

  // Si un no-admin llegara a estar en 'cortes', lo regresamos a 'operacion'
  useEffect(() => {
    if (!isAdmin && activeSubTab !== 'operacion') {
      setActiveSubTab('operacion');
    }
  }, [isAdmin, activeSubTab]);

  // Si otro dispositivo cerró definitivamente el turno mientras el modal estaba abierto, lo cerramos
  useEffect(() => {
    if (
      activeClosingShiftId &&
      !closingShifts.some((s) => s.id === activeClosingShiftId) &&
      !submittingShift &&
      !startingClose &&
      !cancellingClose
    ) {
      setActiveClosingShiftId(null);
    }
  }, [activeClosingShiftId, closingShifts, submittingShift, startingClose, cancellingClose]);

  const isHistoricalMode = Boolean(historicalQuery);

  const anyModalOpen =
    confirmModal.isOpen ||
    isOpenShiftModalVisible ||
    Boolean(activeClosingShift) ||
    Boolean(justClosedShift) ||
    Boolean(selectedHistoryShift);

  useBarcodeScanner({
    enabled: canViewMovements && activeSubTab === 'operacion' && !loading && !anyModalOpen,
    onScan: (scannedCode) => {
      const cleanCode = normalizeScanCode(scannedCode);
      if (!cleanCode) return;
      setSearchTerm(cleanCode);
      if (isHistoricalBarcode(cleanCode)) {
        if (filterSource !== 'ALL') setFilterSource('ALL');
        setHistoricalQuery(cleanCode);
      }
    },
  });

  useEffect(() => {
    if (!canViewMovements) return;
    const normalized = normalizeScanCode(searchTerm);

    if (!normalized) {
      if (historicalQuery) setHistoricalQuery('');
      return;
    }

    if (isHistoricalBarcode(normalized)) {
      if (normalized === historicalQuery) return;
      const timer = setTimeout(() => {
        if (filterSource !== 'ALL') setFilterSource('ALL');
        setHistoricalQuery(normalized);
      }, 350);
      return () => clearTimeout(timer);
    } else if (historicalQuery) {
      setHistoricalQuery('');
    }
  }, [canViewMovements, searchTerm, historicalQuery, filterSource, setHistoricalQuery]);

  // Handlers de turno y corte
  const handleStartCloseCurrentShift = async () => {
    if (!currentShift?.id || isShiftActionBusy) return;
    const lockedShift = await startCloseShift(currentShift.id, { isResume: false });
    if (lockedShift) {
      setActiveClosingShiftId(lockedShift.id);
    }
  };

  const handleResumeClosingShift = async (shiftToResume) => {
    if (!shiftToResume?.id || isShiftActionBusy) return;
    const syncedShift = await startCloseShift(shiftToResume.id, { isResume: true });
    if (syncedShift) {
      setActiveClosingShiftId(syncedShift.id);
    }
  };

  const handlePauseBlindClose = async (shiftId, draftPayload, { hasUnsavedChanges } = {}) => {
    if (isShiftActionBusy) return;
    if (shiftId && hasUnsavedChanges) {
      await saveDraftCount(shiftId, draftPayload, { silent: false });
    } else if (shiftId) {
      toast('Conteo en pausa · Tu avance quedó guardado', { icon: '⏸️' });
    }
    setActiveClosingShiftId(null);
  };

  const handleCancelBlindClose = async (shiftId) => {
    const targetId = shiftId || activeClosingShiftId;
    if (!targetId || isShiftActionBusy) return;
    const released = await cancelCloseShift(targetId);
    if (released) {
      setActiveClosingShiftId(null);
    }
  };

  const handleConfirmBlindClose = async (shiftId, payload) => {
    const closed = await closeShift(shiftId, payload);
    if (closed) {
      setActiveClosingShiftId(null);
      setJustClosedShift(closed);
    }
  };

  const handleSelectHistoryShift = async (shift) => {
    setSelectedHistoryShift(shift);
    setAuditDetail(null);
    await fetchShiftAuditDetail(shift.id);
  };

  const handleCloseAuditModal = () => {
    setJustClosedShift(null);
    setSelectedHistoryShift(null);
    setAuditDetail(null);
  };

  const handleExitHistoricalMode = () => {
    setSearchTerm('');
    clearHistoricalSearch();
  };

  const handleDateChange = (newDate) => {
    if (historicalQuery) {
      setSearchTerm('');
      clearHistoricalSearch();
    }
    setSelectedDate(newDate);
  };

  const setToday = () => {
    handleDateChange(getMexicoTodayYMD());
  };

  // Cálculos memorizados de movimientos
  const paymentStats = useMemo(() => computePaymentStats(transactions), [transactions]);

  const groupedMovements = useMemo(
    () => groupTransactionsToMovements(transactions),
    [transactions]
  );

  const filteredMovements = useMemo(
    () => filterGroupedMovements(groupedMovements, { filterSource, searchTerm }),
    [groupedMovements, filterSource, searchTerm]
  );

  const historicalSummary = useMemo(
    () => computeHistoricalSummary(isHistoricalMode, groupedMovements),
    [isHistoricalMode, groupedMovements]
  );

  if (loadingShift || (canViewMovements && loading)) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg overflow-hidden">
        <motion.div
          animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
          className="w-24 h-24 bg-white dark:bg-gray-900 rounded-[2.5rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-800"
        >
          <Calculator size={40} className="text-orange-500" />
        </motion.div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
          Cargando Caja
        </h2>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2">
          <Loader2 size={16} className="animate-spin text-orange-500" /> Sincronizando turno y movimientos...
        </p>
      </div>
    );
  }

  const maxDateLimit = getMexicoTodayYMD();
  const activeAuditShift =
    justClosedShift || (isAdmin ? auditDetail?.shift || selectedHistoryShift : null);
  const activeAuditTransactions = justClosedShift || !isAdmin ? [] : auditDetail?.transactions || [];

  return (
    <>
      {!canViewMovements ? (
        <EmployeeBlindShiftView
          currentShift={currentShift}
          closingShifts={closingShifts}
          isShiftActionBusy={isShiftActionBusy}
          startingClose={startingClose}
          cancellingClose={cancellingClose}
          onOpenShiftModal={() => setIsOpenShiftModalVisible(true)}
          onStartCloseCurrentShift={handleStartCloseCurrentShift}
          onResumeClosingShift={handleResumeClosingShift}
          onCancelBlindClose={handleCancelBlindClose}
        />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="h-full w-full flex-1 flex flex-col bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 transition-colors duration-300 relative overflow-hidden"
        >
          {/* HEADER + PESTAÑAS + SWITCH EN TIEMPO REAL */}
          <header className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-5 bg-white dark:bg-gray-900 lya:bg-lya-surface p-5 sm:p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0 z-10 relative">
            <div className="flex items-center space-x-4">
              <div className="bg-orange-500 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md shadow-orange-500/20 lya:shadow-lya-primary/20">
                <Calculator size={28} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight">
                    {isAdmin ? 'Caja y Cortes' : 'Caja y Movimientos'}
                  </h1>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Consulta habilitada
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5">
                  {isAdmin
                    ? 'Turnos con arqueo ciego, relevo inmediato y auditoría de cortes'
                    : 'Consulta de movimientos habilitada temporalmente por Administración'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full xl:w-auto">
              {/* Switch en vivo para Administradores */}
              {isAdmin && (
                <motion.button
                  whileTap={!togglingEmployeeCashView ? { scale: 0.96 } : {}}
                  type="button"
                  disabled={togglingEmployeeCashView}
                  onClick={toggleEmployeeCashView}
                  title={
                    employeeCashViewEnabled
                      ? 'Los Empleados pueden consultar movimientos. Clic para volver a Arqueo Ciego al instante.'
                      : 'Los Empleados están en Arqueo Ciego. Clic para permitirles consultar movimientos en tiempo real.'
                  }
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-black transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-60 ${
                    employeeCashViewEnabled
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-gray-600 dark:text-gray-300 lya:text-lya-text'
                  }`}
                >
                  {togglingEmployeeCashView ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : employeeCashViewEnabled ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <Users size={15} />
                    </>
                  ) : (
                    <Lock size={14} className="text-amber-500" />
                  )}
                  <span>
                    Empleados: {employeeCashViewEnabled ? 'Visible' : 'Ciego'}
                  </span>
                </motion.button>
              )}

              {/* Selector de pestañas (solo Admin tiene Historial de Cortes) */}
              {isAdmin && (
                <div className="flex bg-gray-100 dark:bg-gray-950 lya:bg-lya-bg p-1 rounded-2xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/30">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('operacion')}
                    className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                      activeSubTab === 'operacion'
                        ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-text shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                    }`}
                  >
                    <Wallet size={15} /> Turno y Movimientos
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('cortes')}
                    className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                      activeSubTab === 'cortes'
                        ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-text shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                    }`}
                  >
                    <History size={15} /> Historial de Cortes
                  </button>
                </div>
              )}

              {activeSubTab === 'operacion' && (
                <div className="flex items-center gap-2">
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={toggleHideAmounts}
                    title={hideAmounts ? 'Mostrar montos en pantalla' : 'Ocultar montos en pantalla'}
                    className={`p-3 rounded-xl border transition-all shadow-sm flex items-center justify-center ${
                      hideAmounts
                        ? 'bg-gray-900 dark:bg-white lya:bg-lya-primary text-white dark:text-gray-900 border-transparent'
                        : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text border-gray-200 dark:border-gray-700 lya:border-lya-border/40 md:hover:bg-gray-100 dark:md:hover:bg-gray-700'
                    }`}
                  >
                    {hideAmounts ? <Eye size={17} /> : <EyeOff size={17} />}
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={setToday}
                    className="px-4 py-3 bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 font-bold text-xs rounded-xl md:hover:bg-orange-200 dark:md:hover:bg-orange-500/30 transition-all shadow-sm lya:bg-lya-primary/10 lya:text-lya-primary"
                  >
                    Hoy
                  </motion.button>

                  <CustomDatePicker
                    value={selectedDate}
                    max={maxDateLimit}
                    onChange={handleDateChange}
                    align="right"
                    showTodayButton={true}
                    allowClear={false}
                    className="flex-1 sm:w-44"
                    buttonClassName="!py-3 !px-3.5 !bg-gray-50 dark:!bg-gray-800 lya:!bg-lya-bg !border-gray-200 dark:!border-gray-700 lya:!border-lya-border/40 shadow-inner"
                  />
                </div>
              )}
            </div>
          </header>

          {/* PESTAÑA 2: HISTORIAL DE CORTES (SOLO ADMIN) */}
          {isAdmin && activeSubTab === 'cortes' ? (
            <ShiftsHistoryTab
              shifts={shiftsHistory}
              loading={loadingHistory}
              printerEnabled={printerEnabled}
              ownerWhatsapp={ownerWhatsapp}
              printingShiftId={printingShiftId}
              onFetchHistory={fetchShiftsHistory}
              onSelectShift={handleSelectHistoryShift}
              onPrintShift={printShiftTicket}
            />
          ) : (
            <>
              <ShiftStatusBanners
                currentShift={currentShift}
                closingShifts={closingShifts}
                isShiftActionBusy={isShiftActionBusy}
                startingClose={startingClose}
                cancellingClose={cancellingClose}
                maskMoney={maskMoney}
                onOpenShiftModal={() => setIsOpenShiftModalVisible(true)}
                onStartCloseCurrentShift={handleStartCloseCurrentShift}
                onResumeClosingShift={handleResumeClosingShift}
                onCancelBlindClose={handleCancelBlindClose}
              />

              <CashKpisBar
                isHistoricalMode={isHistoricalMode}
                resumen={resumen}
                paymentStats={paymentStats}
                maskMoney={maskMoney}
              />

              <CashMovementsSection
                isAdmin={isAdmin}
                loading={loading}
                searchingHistory={searchingHistory}
                selectedDate={selectedDate}
                historicalQuery={historicalQuery}
                setHistoricalQuery={setHistoricalQuery}
                isHistoricalMode={isHistoricalMode}
                historicalSummary={historicalSummary}
                filteredMovements={filteredMovements}
                filterSource={filterSource}
                onFilterChange={setFilterSource}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                showModDetails={showModDetails}
                setShowModDetails={setShowModDetails}
                onExitHistoricalMode={handleExitHistoricalMode}
                maskMoney={maskMoney}
                hideAmounts={hideAmounts}
                onCancelTransaction={handleCancelTransaction}
                onRestoreTransaction={handleRestoreTransaction}
                confirmModal={confirmModal}
                closeConfirmModal={closeConfirmModal}
                executeConfirmAction={executeConfirmAction}
              />
            </>
          )}
        </motion.div>
      )}

      {/* MODALES GLOBALES DE TURNOS Y AUDITORÍA (no se desmontan si cambia el switch en vivo) */}
      <QuickOpenShiftModal
        isOpen={isOpenShiftModalVisible}
        user={user}
        onClose={() => setIsOpenShiftModalVisible(false)}
        onSuccess={() => {
          setIsOpenShiftModalVisible(false);
          refreshCurrentShift({ silent: true });
        }}
      />

      <BlindCloseShiftModal
        isOpen={Boolean(activeClosingShift)}
        shift={activeClosingShift}
        submitting={submittingShift}
        savingDraft={savingDraft}
        cancelling={cancellingClose}
        onPause={handlePauseBlindClose}
        onSaveDraft={saveDraftCount}
        onCancelClose={handleCancelBlindClose}
        onConfirmClose={handleConfirmBlindClose}
      />

      <ShiftAuditModal
        isOpen={Boolean(activeAuditShift)}
        shift={activeAuditShift}
        transactions={activeAuditTransactions}
        loadingDetail={loadingAudit}
        isJustClosed={Boolean(justClosedShift)}
        isAdmin={isAdmin}
        printerEnabled={printerEnabled}
        ownerWhatsapp={ownerWhatsapp}
        printingShiftId={printingShiftId}
        onPrint={printShiftTicket}
        sendingEmailShiftId={sendingEmailShiftId}
        onSendEmail={sendShiftByEmail}
        onClose={handleCloseAuditModal}
      />
    </>
  );
};