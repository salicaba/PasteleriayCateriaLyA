// frontend/src/modules/cash/controllers/useShiftController.js
import { useState, useEffect, useCallback, useRef } from 'react';
import client from '../../../api/client';
import { socket } from '../../../api/socket';
import toast from 'react-hot-toast';

export const useShiftController = (user) => {
  const [currentShift, setCurrentShift] = useState(null);
  const [loadingShift, setLoadingShift] = useState(true);
  const [submittingShift, setSubmittingShift] = useState(false);
  const [startingClose, setStartingClose] = useState(false);
  const [cancellingClose, setCancellingClose] = useState(false);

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

  const fetchCurrentShift = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingShift(true);
    try {
      const res = await client.get('/cash/shifts/current', {
        params: { _t: Date.now() },
      });
      setCurrentShift(res.data?.hasOpenShift ? res.data.shift : null);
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
      }
    } catch {
      // Silencioso: si falla settings, desactiva impresión térmica por seguridad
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
    };

    socket.on('cash:shift_opened', scheduleShiftRefresh);
    socket.on('cash:shift_closing', scheduleShiftRefresh);
    socket.on('cash:shift_closing_cancelled', scheduleShiftRefresh);
    socket.on('cash:shift_closed', scheduleShiftRefresh);
    socket.on('cash:updated', scheduleShiftRefresh);
    socket.on('config:update', handleConfigUpdate);
    socket.on('connect', scheduleShiftRefresh);

    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      socket.off('cash:shift_opened', scheduleShiftRefresh);
      socket.off('cash:shift_closing', scheduleShiftRefresh);
      socket.off('cash:shift_closing_cancelled', scheduleShiftRefresh);
      socket.off('cash:shift_closed', scheduleShiftRefresh);
      socket.off('cash:updated', scheduleShiftRefresh);
      socket.off('config:update', handleConfigUpdate);
      socket.off('connect', scheduleShiftRefresh);
    };
  }, [user, fetchCurrentShift]);

  const openShift = useCallback(async ({ openingAmount, openingNotes = '' }) => {
    setSubmittingShift(true);
    try {
      const res = await client.post('/cash/shifts/open', {
        openingAmount: Number(openingAmount),
        openingNotes: openingNotes.trim() || undefined,
      });
      const opened = res.data?.shift || null;
      setCurrentShift(opened);
      toast.success(`Turno ${opened?.folio || ''} abierto correctamente`);
      return opened;
    } catch (error) {
      const code = error.response?.data?.code;
      if (code === 'SHIFT_ALREADY_OPEN' || code === 'SHIFT_CLOSING_IN_PROGRESS') {
        const existing = error.response?.data?.shift || null;
        if (existing) setCurrentShift(existing);
        else fetchCurrentShift({ silent: true });

        if (code === 'SHIFT_CLOSING_IN_PROGRESS') {
          toast.error(error.response?.data?.message || 'Hay un corte en proceso. Espera a que termine.');
          throw error;
        }
        toast(error.response?.data?.message || 'Ya existe un turno abierto.', { icon: 'ℹ️' });
        return existing;
      }
      toast.error(error.response?.data?.message || 'No se pudo abrir el turno de caja');
      throw error;
    } finally {
      setSubmittingShift(false);
    }
  }, [fetchCurrentShift]);

  const startCloseShift = useCallback(async (shiftId) => {
    if (!shiftId) return null;
    setStartingClose(true);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/start-close`);
      const updated = res.data?.shift || null;
      if (updated) setCurrentShift(updated);
      toast('Corte iniciado · Cobros pausados mientras cuentas el cajón', { icon: '🔒' });
      return updated;
    } catch (error) {
      fetchCurrentShift({ silent: true });
      toast.error(error.response?.data?.message || 'No se pudo iniciar el corte de caja');
      return null;
    } finally {
      setStartingClose(false);
    }
  }, [fetchCurrentShift]);

  const cancelCloseShift = useCallback(async (shiftId) => {
    if (!shiftId) return null;
    setCancellingClose(true);
    try {
      const res = await client.post(`/cash/shifts/${shiftId}/cancel-close`);
      const updated = res.data?.shift || null;
      if (updated) setCurrentShift(updated);
      toast.success('Corte cancelado · La caja vuelve a aceptar cobros');
      return updated;
    } catch (error) {
      fetchCurrentShift({ silent: true });
      toast.error(error.response?.data?.message || 'No se pudo liberar el corte de caja');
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
      setCurrentShift(null);
      toast.success('Corte confirmado y cerrado definitivamente');
      return closed;
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error al confirmar el corte de caja');
      throw error;
    } finally {
      setSubmittingShift(false);
    }
  }, []);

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
    loadingShift,
    submittingShift,
    startingClose,
    cancellingClose,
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
    openShift,
    startCloseShift,
    cancelCloseShift,
    closeShift,
    fetchShiftsHistory,
    fetchShiftAuditDetail,
    printShiftTicket,
    sendShiftByEmail,
  };
};