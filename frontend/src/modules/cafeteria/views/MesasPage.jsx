// src/modules/cafeteria/views/MesasPage.jsx
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Grid, ShoppingBag, Plus, Store, Loader2, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import client from '../../../api/client';
import { socket } from '../../../api/socket';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';

import { useMesasController } from '../controllers/useMesasController';
import { MesaCard } from './MesaCard';
import { PosModal } from './PosModal';
import { NuevoPedidoLlevarModal } from './NuevoPedidoLlevarModal';

import { MesasHeader } from './components/MesasHeader';
import { CancelOrderModal } from './modals/CancelOrderModal';
import { PapeleraModal } from './modals/PapeleraModal';
import { VentasHoyModal } from './modals/VentasHoyModal';

const normalizeScanCode = (str) =>
  String(str || '').trim().toUpperCase().replace(/'/g, '-');

const isTicketBarcode = (str) =>
  /^(MIX|CAF|PAS|MOS|PED)-[A-Z0-9]{4,}$/.test(normalizeScanCode(str));

export const MesasPage = () => {
  const {
    mesasSalon, mesasLlevar, isLoading,
    handleLiberarMesa, handleUpdateTotal, handleUnirMesas, handlePagoParcial,
    nuevoPedidoVitrina, nuevoPedidoLlevar, handleRestoreOrder, handleRestoreItem,
    handleCancelOrder,
    dailySummary,
    fetchSummary
  } = useMesasController();

  const [selectedMesa, setSelectedMesa] = useState(null);
  const [showLlevarModal, setShowLlevarModal] = useState(false);
  const [activeTab, setActiveTab] = useState('salon');

  const [orderToCancel, setOrderToCancel] = useState(null);
  const [isCanceling, setIsCanceling] = useState(false);

  const [isCreatingMostrador, setIsCreatingMostrador] = useState(false);
  const [restoringOrderId, setRestoringOrderId] = useState(null);
  const [restoringItemId, setRestoringItemId] = useState(null);

  const [disabledQrs, setDisabledQrs] = useState([]);
  const [globalQrActive, setGlobalQrActive] = useState(true);

  const [toastMessage, setToastMessage] = useState(null);
  const [toastType, setToastType] = useState('success');

  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const [showPapelera, setShowPapelera] = useState(false);
  const [showVendidos, setShowVendidos] = useState(false);
  const [vendidosSearchCode, setVendidosSearchCode] = useState('');

  const wasActiveIdRef = useRef(null);
  const isClosingPosRef = useRef(false);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await client.get('/settings');
        if (res.data.qr_service_active !== undefined) {
          setGlobalQrActive(res.data.qr_service_active !== 'false');
        }
        if (res.data.disabled_qrs) {
          const parsed = typeof res.data.disabled_qrs === 'string' ? JSON.parse(res.data.disabled_qrs) : res.data.disabled_qrs;
          setDisabledQrs(Array.isArray(parsed) ? parsed : []);
        }
      } catch (error) {
        console.error("Error al obtener config granular", error);
      }
    };

    fetchConfig();

    const handleConfigUpdate = (updates) => {
      if (updates) {
        if (updates.qr_service_active !== undefined) {
          setGlobalQrActive(updates.qr_service_active !== 'false');
        }
        if (updates.disabled_qrs !== undefined) {
          const parsed = typeof updates.disabled_qrs === 'string' ? JSON.parse(updates.disabled_qrs) : updates.disabled_qrs;
          setDisabledQrs(Array.isArray(parsed) ? parsed : []);
        }
      }
    };

    socket.on('config:update', handleConfigUpdate);
    socket.on('qr:status_changed', (status) => setGlobalQrActive(status));

    return () => {
      socket.off('config:update', handleConfigUpdate);
      socket.off('qr:status_changed');
    };
  }, []);

  useEffect(() => {
    if (selectedMesa && !isLoading) {
      if (isClosingPosRef.current) return;

      const todasLasMesas = [...mesasSalon, ...mesasLlevar];

      const mesaActualizada = todasLasMesas.find(m =>
        m.id === selectedMesa.id ||
        (m.orderId && selectedMesa.orderId && m.orderId === selectedMesa.orderId)
      );

      if (mesaActualizada) {
        wasActiveIdRef.current = selectedMesa.id;
        if (mesaActualizada.orderId !== selectedMesa.orderId || mesaActualizada.estado !== selectedMesa.estado) {
          setSelectedMesa(mesaActualizada);
        }
      } else if (wasActiveIdRef.current === selectedMesa.id) {
        setSelectedMesa(null);
        wasActiveIdRef.current = null;
      }
    } else {
      wasActiveIdRef.current = null;
      isClosingPosRef.current = false;
    }
  }, [mesasSalon, mesasLlevar, selectedMesa, isLoading]);

  const ingresosTotales = useMemo(() => {
    return (dailySummary.transactions || []).filter(
      t => t.type === 'INCOME' && t.status !== 'CANCELLED' && Number(t.amount) !== 0
    );
  }, [dailySummary.transactions]);

  const ventasUnificadasCount = useMemo(() => {
    const uniqueKeys = new Set();
    ingresosTotales.forEach(tx => {
      const rawFolio = String(tx.folio || '');
      if (rawFolio.startsWith('CAF-') || rawFolio.startsWith('PAS-')) {
        uniqueKeys.add(`POS_${rawFolio.replace(/^(CAF-|PAS-)/, '')}`);
      } else {
        uniqueKeys.add(`TX_${tx.id}`);
      }
    });
    return uniqueKeys.size;
  }, [ingresosTotales]);

  // ESCÁNER DE TICKETS EN MAPA DE MESAS (abre Vendidos Hoy filtrado o cuenta abierta)
  const isTicketScannerEnabled =
    !isLoading &&
    !selectedMesa &&
    !showLlevarModal &&
    !orderToCancel &&
    !showPapelera &&
    !showVendidos;

  useBarcodeScanner({
    enabled: isTicketScannerEnabled,
    onScan: (scannedCode) => {
      const cleanCode = normalizeScanCode(scannedCode);
      if (!isTicketBarcode(cleanCode)) return;

      const coreCode = cleanCode.replace(/^(MIX|CAF|PAS|MOS)-/, '');
      const lowerFull = cleanCode.toLowerCase();
      const lowerCore = coreCode.toLowerCase();

      // 1. Buscar primero en cobros de hoy (Vendidos Hoy)
      const existsInTodaySales = ingresosTotales.some((tx) => {
        const ref = String(tx.referenceId || '').toLowerCase();
        const folio = String(tx.folio || '').toLowerCase();
        const desc = String(tx.description || '').toLowerCase();
        return (
          ref.includes(lowerFull) ||
          folio.includes(lowerFull) ||
          desc.includes(lowerFull) ||
          (lowerCore.length >= 4 && (ref.includes(lowerCore) || folio.includes(lowerCore) || desc.includes(lowerCore)))
        );
      });

      if (existsInTodaySales) {
        setVendidosSearchCode(cleanCode);
        setShowVendidos(true);
        return;
      }

      // 2. Respaldo: si sigue siendo una mesa/llevar abierta (ej. pago parcial de una cuenta)
      const todasAbiertas = [...mesasSalon, ...mesasLlevar];
      const openMatch = todasAbiertas.find((m) =>
        m.orderId && String(m.orderId).toLowerCase().startsWith(lowerCore)
      );

      if (openMatch) {
        setSelectedMesa(openMatch);
        showToast(`Cuenta abierta encontrada (${cleanCode})`, 'success');
        return;
      }

      showToast(
        `${cleanCode} no está en ventas de hoy. Escanéalo en Caja para ver fechas anteriores.`,
        'warning'
      );
    },
  });

  const onRestoreOrder = async (orderId) => {
    setRestoringOrderId(orderId);
    try {
      await handleRestoreOrder(orderId);
      showToast('Cuenta restaurada con éxito', 'success');
      fetchSummary();
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al restaurar la cuenta', 'error');
    } finally {
      setRestoringOrderId(null);
    }
  };

  const onRestoreItem = async (orderId, itemId) => {
    setRestoringItemId(itemId);
    try {
      await handleRestoreItem(orderId, itemId);
      showToast('Producto restaurado con éxito', 'success');
      fetchSummary();
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al restaurar producto', 'error');
    } finally {
      setRestoringItemId(null);
    }
  };

  const handleCreateMostrador = async () => {
    setIsCreatingMostrador(true);
    try {
      const mesaVitrina = await nuevoPedidoVitrina();
      if (mesaVitrina) {
        setSelectedMesa(mesaVitrina);
        showToast('Cuenta de mostrador abierta', 'success');
      }
    } finally {
      setIsCreatingMostrador(false);
    }
  };

  const confirmCancelOrder = async (orderId) => {
    setIsCanceling(true);
    try {
      await handleCancelOrder(orderId, 'Cuenta cancelada desde POS');
      showToast('Cuenta eliminada correctamente', 'success');
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al cancelar', 'error');
    } finally {
      setIsCanceling(false);
      setOrderToCancel(null);
      fetchSummary();
    }
  };

  if (isLoading) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center overflow-hidden bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg transition-colors duration-300">
        <motion.div
          animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          className="w-24 h-24 bg-white dark:bg-gray-900 rounded-[2rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40"
        >
          <Store size={40} className="text-orange-500 lya:text-lya-primary" />
        </motion.div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight text-center">
          Cargando Punto de Venta
        </h2>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2 text-center">
          <Loader2 size={16} className="animate-spin text-orange-500 lya:text-lya-primary" /> Sincronizando datos...
        </p>
      </div>
    );
  }

  const mesasOcupadas = mesasSalon.filter(m => m.estado === 'ocupada').length;
  const isLlevarPaused = !globalQrActive || disabledQrs.includes('llevar');

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="h-full w-full flex-1 flex flex-col overflow-hidden bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg transition-colors duration-300"
    >

      <AnimatePresence>
        {toastMessage && (
          <div className="fixed top-8 left-0 right-0 z-[9999] flex justify-center pointer-events-none px-4">
            <motion.div
              initial={{ opacity: 0, y: -50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              className={`bg-white dark:bg-gray-900 lya:bg-lya-surface text-gray-800 dark:text-white lya:text-lya-text px-6 py-4 rounded-full shadow-2xl flex items-center justify-center gap-3 font-bold border pointer-events-auto transition-colors max-w-md w-full sm:w-auto ${
                toastType === 'error' ? 'border-red-100 dark:border-red-900/30 lya:border-red-500/30' :
                toastType === 'warning' ? 'border-amber-100 dark:border-amber-900/30 lya:border-amber-500/30' :
                'border-emerald-100 dark:border-emerald-900/30 lya:border-lya-primary/30'
              }`}
            >
              <div className={`p-1.5 rounded-full shrink-0 ${
                toastType === 'error' ? 'bg-red-100 dark:bg-red-500/20 text-red-500' :
                toastType === 'warning' ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-500 lya:text-amber-400' :
                'bg-emerald-100 dark:bg-emerald-500/20 lya:bg-lya-primary/20 text-emerald-500 lya:text-lya-primary'
              }`}>
                {toastType === 'error' ? <AlertCircle size={20} /> : toastType === 'warning' ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
              </div>
              <div className="flex flex-col items-center justify-center text-center w-full">
                <span className="text-sm leading-tight text-center">{toastMessage}</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <MesasHeader
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        handleCreateMostrador={handleCreateMostrador}
        isCreatingMostrador={isCreatingMostrador}
        mesasOcupadas={mesasOcupadas}
        mesasSalonLength={mesasSalon.length}
        mesasLlevarLength={mesasLlevar.length}
        ingresosTotalesLength={ventasUnificadasCount}
        papeleraCount={dailySummary.papeleraCount}
        showVendidos={showVendidos}
        setShowVendidos={setShowVendidos}
        showPapelera={showPapelera}
        setShowPapelera={setShowPapelera}
      />

      <div className="flex-1 w-full relative px-4 md:px-6 pb-6 overflow-y-auto custom-scrollbar">
        <AnimatePresence mode="wait">
          {activeTab === 'salon' && (
            <motion.div key="salon-view" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="pt-2">
              <div className="flex items-center gap-2 mb-4 px-2">
                <Grid className="text-gray-400" size={20} />
                <h3 className="text-lg font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">Mesas del Salón</h3>
              </div>

              {mesasSalon.length === 0 ? (
                <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 rounded-[2.5rem] p-8 flex flex-col items-center justify-center text-gray-400 shadow-sm mt-2">
                  <Store size={48} className="mb-3 opacity-50 text-gray-300 dark:text-gray-600 lya:text-lya-text/40" strokeWidth={1.5} />
                  <p className="text-sm font-bold text-center text-gray-500 dark:text-gray-400 lya:text-lya-text/60">No hay mesas en el salón en este momento.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {mesasSalon.map(mesa => {
                    const isQrPaused = !globalQrActive || disabledQrs.includes(`mesa-${mesa.numero}`);

                    return (
                      <MesaCard
                        key={mesa.id}
                        mesa={mesa}
                        onClick={() => setSelectedMesa(mesa)}
                        isQrPaused={isQrPaused}
                      />
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'llevar' && (
            <motion.div key="llevar-view" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="pt-2">
              <div className="flex items-center justify-between mb-4 px-2">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="text-gray-400" size={20} />
                  <h3 className="text-lg font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">Cuentas Para Llevar</h3>
                  {isLlevarPaused && (
                    <span className="bg-amber-500 text-white text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-widest shadow-sm ml-2 pointer-events-none">
                      QR Pausado
                    </span>
                  )}
                </div>

                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowLlevarModal(true)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase transition-transform shadow-sm outline-none select-none bg-gray-900 dark:bg-white lya:bg-lya-secondary text-white dark:text-gray-900 lya:text-lya-surface active:scale-95 md:hover:shadow-md"
                >
                  <Plus size={14} className="pointer-events-none" />
                  <span className="pointer-events-none">Nueva Cuenta</span>
                </motion.button>
              </div>

              {mesasLlevar.length === 0 ? (
                <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 rounded-[2.5rem] p-8 flex flex-col items-center justify-center text-gray-400 shadow-sm mt-2">
                  <ShoppingBag size={48} className="mb-3 opacity-50 text-gray-300 dark:text-gray-600 lya:text-lya-text/40" strokeWidth={1.5} />
                  <p className="text-sm font-bold text-center text-gray-500 dark:text-gray-400 lya:text-lya-text/60">No hay cuentas activas para llevar en este momento.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {mesasLlevar.map(pedido => (
                    <MesaCard
                      key={pedido.id}
                      mesa={pedido}
                      onClick={() => setSelectedMesa(pedido)}
                      onCancel={() => setOrderToCancel(pedido)}
                      isQrPaused={isLlevarPaused}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {typeof document !== 'undefined' && createPortal(
        <>
          {showLlevarModal && (
            <NuevoPedidoLlevarModal
              isOpen={showLlevarModal}
              onClose={() => setShowLlevarModal(false)}
              onSubmit={async (param1, param2) => {
                let nombre = 'Cliente';
                let tel = '';
                if (typeof param1 === 'object' && param1 !== null) {
                  nombre = param1.nombreCliente || param1.nombre || 'Cliente';
                  tel = param1.telefono || param1.tel || '';
                } else {
                  nombre = param1 || 'Cliente';
                  tel = param2 || '';
                }
                const nuevaMesa = await nuevoPedidoLlevar(nombre, tel);
                if (nuevaMesa) {
                  setSelectedMesa(nuevaMesa);
                  showToast('Cuenta para llevar creada', 'success');
                }
                setShowLlevarModal(false);
              }}
            />
          )}

          {selectedMesa && (
            <PosModal
              key={selectedMesa.id}
              isOpen={!!selectedMesa}
              onClose={() => {
                isClosingPosRef.current = false;
                const closingId = selectedMesa.id;
                setSelectedMesa(prev => (prev?.id === closingId ? null : prev));
              }}
              onClosingChange={(closing) => {
                isClosingPosRef.current = closing;
              }}
              mesa={selectedMesa}
              todasLasMesas={mesasSalon}
              onTableRelease={handleLiberarMesa}
              onUpdateTotal={handleUpdateTotal}
              onUnirMesas={handleUnirMesas}
              onPagoParcial={handlePagoParcial}
              showToast={showToast}
            />
          )}

          <CancelOrderModal
            orderToCancel={orderToCancel}
            isCanceling={isCanceling}
            onClose={() => setOrderToCancel(null)}
            onConfirm={confirmCancelOrder}
          />

          <PapeleraModal
            isOpen={showPapelera}
            onClose={() => setShowPapelera(false)}
            dailySummary={dailySummary}
            mesasSalon={mesasSalon}
            mesasLlevar={mesasLlevar}
            selectedMesa={selectedMesa}
            onRestoreOrder={onRestoreOrder}
            restoringOrderId={restoringOrderId}
            onRestoreItem={onRestoreItem}
            restoringItemId={restoringItemId}
          />

          <VentasHoyModal
            isOpen={showVendidos}
            onClose={() => {
              setShowVendidos(false);
              setVendidosSearchCode('');
            }}
            ingresosTotales={ingresosTotales}
            vendidosOrders={dailySummary.vendidosOrders || []}
            initialSearch={vendidosSearchCode}
          />
        </>,
        document.body
      )}
    </motion.div>
  );
};