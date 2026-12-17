// src/modules/cash/controllers/useCashController.js
import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../../../api/client';
import { socket } from '../../../api/socket';
import toast from 'react-hot-toast';

export const useCashController = (user) => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchingHistory, setSearchingHistory] = useState(false);
  const [historicalQuery, setHistoricalQuery] = useState('');

  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    actionType: null,
    transactionId: null,
    title: '',
    message: ''
  });

  const syncTimerRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);

  const fetchTransactions = useCallback(async ({ date, referenceId = '', silent = false } = {}) => {
    const isHistorical = Boolean(referenceId && String(referenceId).trim());

    if (!silent) {
      if (isHistorical || hasLoadedOnceRef.current) {
        setSearchingHistory(true);
      } else {
        setLoading(true);
      }
    }

    try {
      const params = isHistorical
        ? { referenceId: String(referenceId).trim(), type: 'INCOME', _t: Date.now() }
        : { date, type: 'INCOME', _t: Date.now() };

      const response = await api.get('/cash', { params });
      setTransactions(response.data || []);
      hasLoadedOnceRef.current = true;
      toast.dismiss('fetch-cash-error');
    } catch (error) {
      if (!silent) {
        toast.error('Error al cargar los movimientos de caja', { id: 'fetch-cash-error' });
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setSearchingHistory(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchTransactions({
      date: selectedDate,
      referenceId: historicalQuery,
      silent: false
    });
  }, [selectedDate, historicalQuery, fetchTransactions]);

  // Sincronización en tiempo real (respeta si estás viendo un día o el historial de un PED-...)
  useEffect(() => {
    const scheduleSilentRefresh = () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        fetchTransactions({
          date: selectedDate,
          referenceId: historicalQuery,
          silent: true
        });
      }, 120);
    };

    socket.on('pos:update', scheduleSilentRefresh);
    socket.on('orderPaid', scheduleSilentRefresh);
    socket.on('orderCancelled', scheduleSilentRefresh);
    socket.on('orderItemCancelled', scheduleSilentRefresh);
    socket.on('pasteleria:updated', scheduleSilentRefresh);
    socket.on('cash:updated', scheduleSilentRefresh);
    socket.on('connect', scheduleSilentRefresh);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      socket.off('pos:update', scheduleSilentRefresh);
      socket.off('orderPaid', scheduleSilentRefresh);
      socket.off('orderCancelled', scheduleSilentRefresh);
      socket.off('orderItemCancelled', scheduleSilentRefresh);
      socket.off('pasteleria:updated', scheduleSilentRefresh);
      socket.off('cash:updated', scheduleSilentRefresh);
      socket.off('connect', scheduleSilentRefresh);
    };
  }, [selectedDate, historicalQuery, fetchTransactions]);

  const clearHistoricalSearch = useCallback(() => {
    setHistoricalQuery('');
  }, []);

  const requestCancelTransaction = (id) => {
    if (user?.role !== 'Administrador') {
      toast.error('Acceso denegado: Solo el Administrador puede anular.');
      return;
    }
    setConfirmModal({
      isOpen: true,
      actionType: 'CANCEL',
      transactionId: id,
      title: 'Anular Ingreso',
      message: '¿Estás completamente seguro de anular este ingreso? Se descontará de la caja y revertirá el estatus en el sistema original.'
    });
  };

  const requestRestoreTransaction = (id) => {
    if (user?.role !== 'Administrador') {
      toast.error('Acceso denegado: Solo el Administrador puede restaurar.');
      return;
    }
    setConfirmModal({
      isOpen: true,
      actionType: 'RESTORE',
      transactionId: id,
      title: 'Restaurar Ingreso',
      message: '¿Restaurar este ingreso? El dinero volverá a sumarse a la caja y se marcará como pagado nuevamente.'
    });
  };

  const closeConfirmModal = () => {
    setConfirmModal({ isOpen: false, actionType: null, transactionId: null, title: '', message: '' });
  };

  const executeConfirmAction = async () => {
    const { actionType, transactionId } = confirmModal;
    if (!transactionId) return;

    closeConfirmModal();

    try {
      if (actionType === 'CANCEL') {
        await api.post(`/cash/${transactionId}/cancel`);
        toast.success('Movimiento anulado exitosamente');
      } else if (actionType === 'RESTORE') {
        await api.post(`/cash/${transactionId}/restore`);
        toast.success('Movimiento restaurado exitosamente');
      }
      fetchTransactions({ date: selectedDate, referenceId: historicalQuery, silent: true });
    } catch (error) {
      toast.error(error.response?.data?.message || `Error al ${actionType === 'CANCEL' ? 'anular' : 'restaurar'} transacción`);
    }
  };

  const resumen = transactions.reduce((acc, tx) => {
    const val = parseFloat(tx.amount) || 0;

    let anuladoParcial = 0;
    const partes = (tx.description || '').split(' | ');

    for (let i = 1; i < partes.length; i++) {
      const mod = partes[i];
      if (mod.includes('-$')) {
        const match = mod.match(/\$\s*(\d+(\.\d+)?)/);
        if (match) {
          anuladoParcial += parseFloat(match[1]);
        }
      }
    }

    let dineroAnulado = anuladoParcial;

    if (tx.status === 'CANCELLED') {
      dineroAnulado += Math.abs(val);
    } else {
      if (val < 0) {
        dineroAnulado += Math.abs(val);
      }

      if (tx.type === 'INCOME') {
        acc.total += val;
        if (tx.source === 'CAFETERIA') acc.cafeteria += val;
        if (tx.source === 'PASTELERIA') acc.pasteleria += val;
      }
    }

    acc.anulados += dineroAnulado;
    return acc;
  }, { total: 0, cafeteria: 0, pasteleria: 0, anulados: 0 });

  return {
    transactions,
    loading,
    searchingHistory,
    historicalQuery,
    setHistoricalQuery,
    clearHistoricalSearch,
    selectedDate,
    setSelectedDate,
    resumen,
    handleCancelTransaction: requestCancelTransaction,
    handleRestoreTransaction: requestRestoreTransaction,
    confirmModal,
    closeConfirmModal,
    executeConfirmAction
  };
};