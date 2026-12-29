// frontend/src/modules/cash/controllers/useShiftController.js
import { useState, useEffect, useCallback, useRef } from 'react';
import client from '../../../api/client';
import { socket } from '../../../api/socket';
import toast from 'react-hot-toast';

export const useShiftController = (user) => {
  const [currentShift, setCurrentShift] = useState(null);
  const [closingShifts, setClosingShifts] = useState([]);
  const [loadingShift, setLoadingShift] = useState(true);
  const [submittingShift, setSubmittingShift] = useState(false);
  const [startingClose, setStartingClose] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [cancellingClose, setCancellingClose] = useState(false);

  // Permiso en tiempo real para que Empleados vean "Turno y Movimientos"
  const [employeeCashViewEnabled, setEmployeeCashViewEnabled] = useState(false);
  const [togglingEmployeeCashView, setTogglingEmployeeCashView] = useState(false);

  // Historial y auditoría (solo Administrador)
  const [shiftsHistory, setShiftsHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [auditDetail, setAuditDetail] = useState(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Hardware, WhatsApp y envío por correo
  const [printerEnabled, setPrinterEnabled] = useState(false);
  const [ownerWhatsapp, setOwnerWhatsapp] = useState('');
  const [printingShiftId, setPrintingShiftId] = useState(null);
  const [sendingEmailShiftId, setSendingEmailShiftId] = useState(null);

  const isAdmin = user?.role === 'Administrador';
  const refreshTimerRef = useRef(null);
  const employeeViewRef = useRef(false);

  const upsertClosingShift = useCallback((shiftObj) => {
    if (!shiftObj?.id) return;
    setClosingShifts((prev) => {
      const exists = prev.some((s) => s.id === shiftObj.id);
      if (exists) {
        return prev.map((s) => (s.id === shiftObj.id ? shiftObj : s));
      }
      return [...prev, shiftObj];
    });
  }, []);

  const fetchCurrentShift = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingShift(true);
    try {
      const res = await client.get('/cash/shifts/current', {
        params: { _t: Date.now() },
      });
      setCurrentShift(res.data?.hasOpenShift ? res.data.shift : null);
      setClosingShifts(Array.isArray(res.data?.closingShifts) ? res.data.closingShifts : []);
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Error al consultar el turno activo', {
          id: 'shift-current-err',
        });
      }
    } finally {
      if (!silent) setLoadingShift(false);
    }
  }, []);

  const fetchSettingsMeta = useCallback(async () => {
    try {
      const res = await client.get('/settings');
      if (res.data) {
        setPrinterEnabled(Boolean(res.data.printer_config?.enabled));
        setOwnerWhatsapp(res.data.whatsapp_number || '');
        const empView =
          res.data.cash_employee_view_enabled === true ||
          res.data.cash_employee_view_enabled === 'true';
        employeeViewRef.current = empView;
        setEmployeeCashViewEnabled(empView);
      }
    } catch {
      // Silencioso: ante error mantenemos valores seguros (impresión off y arqueo ciego on)
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchCurrentShift({ silent: false });
    fetchSettingsMeta();
  }, [user, fetchCurrentShift, fetchSettingsMeta]);

  // Sincronización en tiempo real en todos los dispositivos
  useEffect(() => {
    if (!user) return;

    const scheduleShiftRefresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        fetchCurrentShift({ silent: true });
      }, 150);
    };

    const handleConfigUpdate = (updates) => {
      if (!updates) return;
      if (updates.printer_config !== undefined) {
        setPrinterEnabled(Boolean(updates.printer_config?.enabled));
      }
      if (updates.whatsapp_number !== undefined) {
        setOwnerWhatsapp(updates.whatsapp_number || '');
      }
      if (updates.cash_employee_view_enabled !== undefined) {
        const nextVal =
          updates.cash_employee_view_enabled === true ||
          updates.cash_employee_view_enabled === 'true';
        const changed = nextVal !== employeeViewRef.current;
        employeeViewRef.current = nextVal;
        setEmployeeCashViewEnabled(nextVal);

        if (!isAdmin && changed) {
          if (nextVal) {
            toast('Un Administrador habilitó la consulta de movimientos en Caja', {
              id: 'emp-cash-view-toggle',
              icon: '👁️',
            });
          } else {
            toast('Modo Arqueo Ciego activado por un Administrador', {
              id: 'emp-cash-view-toggle',
              icon: '🔒',
            });
          }
        }
      }
    };

    const handleReconnect = () => {
      scheduleShiftRefresh();
      fetchSettingsMeta();
    };

    socket.on('cash:shift_opened', scheduleShiftRefresh);
    socket.on('cash:shift_closing', scheduleShiftRefresh);
    socket.on('cash:shift_draft_saved', scheduleShiftRefresh);
    socket.on('cash:shift_closing_cancelled', scheduleShiftRefresh);
    socket.on('cash:shift_closed', scheduleShiftRefresh);
    socket.on('cash:updated', scheduleShiftRefresh);
    socket.on('config:update', handleConfigUpdate);
    socket.on('connect', handleReconnect);

    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      socket.off('cash:shift_opened', scheduleShiftRefresh);
      socket.off('cash:shift_closing', scheduleShiftRefresh);
      socket.off('cash:shift_draft_saved', scheduleShiftRefresh);
      socket.off('cash:shift_closing_cancelled', scheduleShiftRefresh);
      socket.off('cash:shift_closed', scheduleShiftRefresh);
      socket.off('cash:updated', scheduleShiftRefresh);
      socket.off('config:update', handleConfigUpdate);
      socket.off('connect', handleReconnect);
    };
  }, [user, isAdmin, fetchCurrentShift, fetchSettingsMeta]);

  const toggleEmployeeCashView = useCallback(async () => {
    if (!isAdmin || togglingEmployeeCashView) return;
    const nextValue = !employeeViewRef.current;
    setTogglingEmployeeCashView(true);
    try {
      await client.put('/settings', { cash_employee_view_enabled: nextValue });
      employeeViewRef.current = nextValue;
      setEmployeeCashViewEnabled(nextValue);
      toast.success(
        nextValue
          ? 'Vista de movimientos habilitada para Empleados en tiempo real'
          : 'Modo Arqueo Ciego restaurado para Empleados al instante',
        { id: 'admin-emp-cash-toggle' }
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'No se pudo actualizar el permiso de vista para Empleados'
      );
    } finally {
      setTogglingEmployeeCashView(false);
    }
  }, [isAdmin, togglingEmployeeCashView]);

  const openShift = useCallback(async ({ openingAmount, openingNotes = '' }) => {
    setSubmittingShift(true);
    try {
      const res = await client.post('/cash/shifts/open', {
        openingAmount: Number(openingAmount),
        openingNotes: openingNotes.trim() || undefined,
      });
      const opened = res.data?.shift || null;
      setCurrentShift(opened);
      fetchCurrentShift({ silent: true });
      toast.success(`Turno ${opened?.folio || ''} abierto correctamente`);
      return opened;
    } catch (error) {
      const code = error.response?.data?.code;
      if (code === 'SHIFT_ALREADY_OPEN') {
        const existing = error.response?.data?.shift || null;
        if (existing) setCurrentShift(existing);
        else fetchCurrentShift({ silent: true });

        toast(error.response?.data?.message || 'Ya existe un turno abierto.', { icon: 'ℹ️' });
        return existing;
      }
      toast.error(error.response?.data?.message || 'No se pudo abrir el turno de caja');
      throw error;
    } finally {
      setSubmittingShift(false);
    }
  }, [fetchCurrentShift]);

  const startCloseShift = useCallback(async (shiftId, { isResume = false } = {}) => {
    if (!shiftId) return null;
    setStartingClose(true);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/start-close`);
      const updated = res.data?.shift || null;
      if (updated) {
        setCurrentShift((prev) => (prev?.id === updated.id ? null : prev));
        upsertClosingShift(updated);
      }
      if (!isResume) {
        toast('Turno congelado para conteo · Otro cajero ya puede abrir relevo', { icon: '🔒' });
      }
      return updated;
    } catch (error) {
      fetchCurrentShift({ silent: true });
      toast.error(error.response?.data?.message || 'No se pudo iniciar el corte de caja');
      return null;
    } finally {
      setStartingClose(false);
    }
  }, [fetchCurrentShift, upsertClosingShift]);

  const saveDraftCount = useCallback(
    async (shiftId, { denominations, closingNotes = '' }, { silent = false } = {}) => {
      if (!shiftId) return null;
      if (!silent) setSavingDraft(true);
      try {
        const res = await client.patch(`/cash/shifts/${shiftId}/draft-count`, {
          denominations,
          closingNotes: closingNotes.trim() || undefined,
        });
        const updated = res.data?.shift || null;
        if (updated) {
          upsertClosingShift(updated);
        }
        if (!silent) {
          toast.success('Conteo guardado · Puedes retomarlo sin perder nada');
        }
        return updated;
      } catch (error) {
        if (!silent) {
          toast.error(error.response?.data?.message || 'No se pudo guardar el borrador del conteo');
        }
        return null;
      } finally {
        if (!silent) setSavingDraft(false);
      }
    },
    [upsertClosingShift]
  );

  const cancelCloseShift = useCallback(async (shiftId) => {
    if (!shiftId) return null;
    setCancellingClose(true);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/cancel-close`);
      const updated = res.data?.shift || null;
      if (updated) {
        setClosingShifts((prev) => prev.filter((s) => s.id !== updated.id));
        setCurrentShift(updated);
      }
      fetchCurrentShift({ silent: true });
      toast.success('Corte cancelado · Este turno vuelve a aceptar cobros');
      return updated;
    } catch (error) {
      fetchCurrentShift({ silent: true });
      toast.error(error.response?.data?.message || 'No se pudo cancelar el corte de caja');
      return null;
    } finally {
      setCancellingClose(false);
    }
  }, [fetchCurrentShift]);

  const closeShift = useCallback(async (shiftId, { denominations, closingNotes = '' }) => {
    setSubmittingShift(true);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/close`, {
        denominations,
        closingNotes: closingNotes.trim() || undefined,
      });
      const closed = res.data?.shift || null;
      setClosingShifts((prev) => prev.filter((s) => s.id !== shiftId));
      setCurrentShift((prev) => (prev?.id === shiftId ? null : prev));
      fetchCurrentShift({ silent: true });
      toast.success('Corte confirmado y cerrado definitivamente');
      return closed;
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error al confirmar el corte de caja');
      throw error;
    } finally {
      setSubmittingShift(false);
    }
  }, [fetchCurrentShift]);

  const fetchShiftsHistory = useCallback(async ({ startDate, endDate } = {}) => {
    if (!isAdmin) return [];
    setLoadingHistory(true);
    try {
      const params = { status: 'CLOSED', _t: Date.now() };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await client.get('/cash/shifts', { params });
      const list = Array.isArray(res.data) ? res.data : [];
      setShiftsHistory(list);
      return list;
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error al cargar historial de cortes');
      return [];
    } finally {
      setLoadingHistory(false);
    }
  }, [isAdmin]);

  const fetchShiftAuditDetail = useCallback(async (shiftId) => {
    if (!isAdmin || !shiftId) return null;
    setLoadingAudit(true);
    try {
      const res = await client.get(`/cash/shifts/${shiftId}`, {
        params: { _t: Date.now() },
      });
      setAuditDetail(res.data);
      return res.data;
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error al cargar auditoría del corte');
      return null;
    } finally {
      setLoadingAudit(false);
    }
  }, [isAdmin]);

  const printShiftTicket = useCallback(async (shiftId) => {
    if (!shiftId) return;
    setPrintingShiftId(shiftId);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/print`);
      toast.success(res.data?.message || 'Ticket de corte enviado a impresión');
    } catch (error) {
      toast.error(error.response?.data?.message || 'No se pudo imprimir el ticket del corte');
    } finally {
      setPrintingShiftId(null);
    }
  }, []);

  const sendShiftByEmail = useCallback(async (shiftId, targetEmail = '') => {
    if (!shiftId || sendingEmailShiftId) return false;
    setSendingEmailShiftId(shiftId);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/email`, {
        targetEmail: String(targetEmail || '').trim() || undefined,
      });
      toast.success(res.data?.message || 'Corte enviado por correo correctamente');
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || 'No se pudo enviar el corte por correo');
      return false;
    } finally {
      setSendingEmailShiftId(null);
    }
  }, [sendingEmailShiftId]);

  return {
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
    refreshCurrentShift: fetchCurrentShift,
    toggleEmployeeCashView,
    openShift,
    startCloseShift,
    saveDraftCount,
    cancelCloseShift,
    closeShift,
    fetchShiftsHistory,
    fetchShiftAuditDetail,
    printShiftTicket,
    sendShiftByEmail,
  };
};