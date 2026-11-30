// src/modules/cafeteria/controllers/useQrController.js
import { useState, useEffect, useCallback } from 'react';
import client from '../../../api/client.js';
import { socket } from '../../../api/socket';

export const useQrController = () => {
  const [mesas, setMesas] = useState([]);
  const [zonaActiva, setZonaActiva] = useState('salon');
  
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  
  // 🔥 NUEVO: Estados para el Kill-Switch del QR
  const [isQrActive, setIsQrActive] = useState(true);
  const [isTogglingQr, setIsTogglingQr] = useState(false);

  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const zonas = [
    { id: 'salon', label: 'Mesas (Salón)' },
    { id: 'llevar', label: 'Público (Para Llevar)' }
  ];

  const qrParaLlevar = {
    url: 'https://lya.menu/llevar',
    activo: true
  };

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }));
    }, 3500);
  };

  const setMesasIfChanged = useCallback((incomingTables) => {
    if (!Array.isArray(incomingTables)) return;
    setMesas((prev) =>
      JSON.stringify(prev) === JSON.stringify(incomingTables) ? prev : incomingTables
    );
  }, []);

  const fetchQrStatus = useCallback(async () => {
    try {
      const res = await client.get('/settings/qr-status');
      setIsQrActive(res.data.active);
    } catch (error) {
      console.error("Error al obtener estado QR:", error);
    }
  }, []);

  const fetchTables = useCallback(async (showLoader = true) => {
    if (showLoader) setIsLoading(true);
    try {
      const response = await client.get('/pos/tables', { params: { _t: Date.now() } });
      if (Array.isArray(response.data)) {
        setMesasIfChanged(response.data);
      }
    } catch (error) {
      if (showLoader) {
        showToast('Error al sincronizar las mesas', 'error');
        setMesas([]);
      }
    } finally {
      if (showLoader) setIsLoading(false);
    }
  }, [setMesasIfChanged]);

  useEffect(() => {
    const fetchInitialData = async () => {
      setIsLoading(true);
      await Promise.all([fetchTables(false), fetchQrStatus()]);
      setIsLoading(false);
    };
    fetchInitialData();
  }, [fetchTables, fetchQrStatus]);

  // 🔥 SINCRONIZACIÓN EN TIEMPO REAL DE MESAS Y ESTADO QR VÍA SOCKET.IO
  useEffect(() => {
    const handleTablesUpdated = (payload) => {
      if (Array.isArray(payload?.tables)) {
        setMesasIfChanged(payload.tables);
        return;
      }
      fetchTables(false);
    };

    const handleQrStatusChanged = (active) => {
      if (typeof active === 'boolean') {
        setIsQrActive(active);
      }
    };

    const handleReconnect = () => {
      fetchTables(false);
      fetchQrStatus();
    };

    socket.on('tables:updated', handleTablesUpdated);
    socket.on('qr:status_changed', handleQrStatusChanged);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('tables:updated', handleTablesUpdated);
      socket.off('qr:status_changed', handleQrStatusChanged);
      socket.off('connect', handleReconnect);
    };
  }, [fetchTables, fetchQrStatus, setMesasIfChanged]);

  const toggleQrService = async (newStatus) => {
    setIsTogglingQr(true);
    try {
      await client.post('/settings/qr-status', { active: newStatus });
      setIsQrActive(newStatus);
      showToast(newStatus ? 'Servicio QR Encendido' : 'Servicio QR Apagado', newStatus ? 'success' : 'warning');
      return true;
    } catch (error) {
      showToast('Error al cambiar el estado', 'error');
      return false;
    } finally {
      setIsTogglingQr(false);
    }
  };

  const addMesa = async () => {
    setIsAdding(true);
    try {
      const response = await client.post('/pos/tables', { zone: 'salon' });
      const createdTable = response.data;
      if (createdTable?.id) {
        setMesas((prev) =>
          prev.some((m) => m.id === createdTable.id) ? prev : [...prev, createdTable]
        );
      } else {
        await fetchTables(false);
      }
      showToast('Mesa agregada exitosamente');
    } catch (error) {
      showToast('No se pudo crear la mesa', 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const removeMesa = async (id) => {
    setRemovingId(id);
    try {
      const response = await client.delete(`/pos/tables/${id}`);
      if (Array.isArray(response.data?.tables)) {
        setMesasIfChanged(response.data.tables);
      } else {
        await fetchTables(false);
      }
      showToast('Mesa eliminada correctamente');
      return true; 
    } catch (error) {
      const errorMsg = error.response?.data?.message || 'Error al eliminar la mesa';
      showToast(errorMsg, 'error');
      return false; 
    } finally {
      setRemovingId(null);
    }
  };

  return { 
    mesas, 
    isLoading, 
    isAdding,
    removingId,
    toast,
    zonas,
    zonaActiva,
    setZonaActiva,
    qrParaLlevar,
    addMesa,
    removeMesa,
    isQrActive,
    isTogglingQr,
    toggleQrService
  };
};