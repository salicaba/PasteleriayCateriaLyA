// src/modules/pasteleria/views/PasteleriaCalendar.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ChevronLeft, ChevronRight, Cake, Clock, CheckCircle2, AlertCircle, FileText,
  Plus, CalendarDays, Eye, CalendarClock, Loader2, Store, ScanBarcode,
  PackageCheck, Ban, AlertTriangle, X, DollarSign, Banknote, Smartphone,
  Wallet, Calculator, MessageCircle
} from 'lucide-react';
import { usePedidosController } from '../controllers/usePedidosController';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import { toLocalDateKey } from '../utils/pasteleriaLabelsPdf';
import {
  hasValidWhatsappPhone,
  extractValidMexicoPhone,
  resolvePasteleriaWhatsappMode,
  buildPasteleriaWhatsappMessage,
  openPasteleriaWhatsapp,
} from '../utils/pasteleriaWhatsapp';
import { CustomDatePicker } from '../../../components/CustomDatePicker';
import NuevoPedidoModal from './NuevoPedidoModal';
import TicketPasteleriaModal from './TicketPasteleriaModal';
import DetallePedidoModal from './DetallePedidoModal';
import RefundConfirmModal from './RefundConfirmModal';
import { PasteleriaLabelsModal } from './PasteleriaLabelsModal';
import client from '../../../api/client';

// --- NUEVO COMPONENTE DE CARGA NEO-BENTO ---
const PasteleriaLoader = () => (
  <div className="h-full w-full flex-1 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg relative z-10 transition-colors duration-300">
    <motion.div
      animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
      transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
      className="w-24 h-24 bg-white dark:bg-gray-900 rounded-[2.5rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40"
    >
      <CalendarClock size={40} className="text-emerald-500 lya:text-lya-primary" />
    </motion.div>
    <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
      Cargando Agenda
    </h2>
    <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-2 flex items-center gap-2">
      <Loader2 size={16} className="animate-spin text-emerald-500 lya:text-lya-primary" /> Sincronizando fechas...
    </p>
  </div>
);

export default function PasteleriaCalendar() {
  const {
    pedidos, loading, loadPedidos,
    isModalOpen, abrirModalNuevoPedido, cerrarModalNuevoPedido, fechaPredefinida,
    abonoModal, setAbonoModal, abonoForm, setAbonoForm, abrirModalAbono,
    ticketModal, abrirTicket, cerrarTicket,
    confirmModal, pedirConfirmacion, cerrarConfirmacion, ejecutarAccionConfirmada,
    detalleModal, abrirDetalles, cerrarDetalles, abrirPedidoPorCodigo,
    pedidoAEditar, iniciarEdicion, calcularFinanzas, guardarPedido,
    registrarAbono, cobrarYEntregarPedido,
    marcarComprobanteEnviado,
    successScreen,
    isSubmitting,
    refundConfirmModal, setRefundConfirmModal, confirmarReembolso
  } = usePedidosController();

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showMobileList, setShowMobileList] = useState(false);
  const [fechaBusqueda, setFechaBusqueda] = useState('');

  // 🔥 Evita que los lotes masivos de vitrina saturen el calendario por defecto
  const [incluirVitrina, setIncluirVitrina] = useState(false);

  // Estados para modales operativos (Etiquetas, Abonos y Confirmación)
  const [labelsModal, setLabelsModal] = useState({ isOpen: false, initialSelectedIds: [] });
  const [transferInfo, setTransferInfo] = useState(null);
  const [modalInputValue, setModalInputValue] = useState('');
  const lockRef = useRef(false);
  const whatsappLockRef = useRef(false);

  const showToast = useCallback((msg, type = 'success') => {
    if (type === 'error') toast.error(msg);
    else if (type === 'warning') toast(msg, { icon: '⚠️' });
    else toast.success(msg);
  }, []);

  // Precarga datos bancarios una vez al abrir la Agenda para el envío por WhatsApp
  useEffect(() => {
    client.get('/settings')
      .then((res) => { if (res.data) setTransferInfo(res.data); })
      .catch((err) => console.error('Error al precargar datos bancarios:', err));
  }, []);

  const handleQuickWhatsappReminder = useCallback((pedido, finanzas) => {
    if (whatsappLockRef.current) return;
    const validPhone = extractValidMexicoPhone(pedido?.telefono);
    if (!validPhone) {
      toast.error('Este pedido no tiene un número de WhatsApp válido (10 dígitos).');
      return;
    }

    whatsappLockRef.current = true;
    const resolvedMode = resolvePasteleriaWhatsappMode(pedido, 'auto');
    const message = buildPasteleriaWhatsappMessage({
      pedido,
      finanzas,
      transferInfo,
      intent: 'auto',
    });

    if (!pedido.comprobanteEnviado) {
      marcarComprobanteEnviado(pedido.id);
    }

    openPasteleriaWhatsapp({
      phone: validPhone,
      message,
      onAfterOpen: () => {
        setTimeout(() => {
          whatsappLockRef.current = false;
        }, 800);
      },
    });

    toast.success(
      resolvedMode === 'initial'
        ? 'Abriendo WhatsApp con el comprobante inicial...'
        : 'Abriendo WhatsApp con recordatorio...'
    );
  }, [transferInfo, marcarComprobanteEnviado]);

  // 🔥 Escáner activo también desde la vista de Agenda
  const isScannerEnabled =
    !loading &&
    !isModalOpen &&
    !abonoModal.isOpen &&
    !confirmModal.isOpen &&
    !labelsModal.isOpen &&
    !refundConfirmModal.isOpen &&
    !ticketModal.isOpen;

  useBarcodeScanner({
    enabled: isScannerEnabled,
    onScan: (scannedCode) => {
      abrirPedidoPorCodigo(scannedCode);
    },
  });

  useEffect(() => {
    if (abonoModal.isOpen) {
      lockRef.current = false;
      if (abonoForm.metodo === 'transferencia') {
        client.get('/settings')
          .then((res) => { if (res.data) setTransferInfo(res.data); })
          .catch((err) => console.error('Error al cargar datos bancarios:', err));
      }
    }
  }, [abonoModal.isOpen, abonoForm.metodo]);

  const totalVitrinaActivos = useMemo(
    () => pedidos.filter((p) => p.tipoPedido === 'VITRINA' && p.estado !== 'entregado' && p.estado !== 'cancelado').length,
    [pedidos]
  );

  if (loading) return <PasteleriaLoader />;

  const getDaysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();

  const daysInMonth = getDaysInMonth(currentMonth);
  const firstDay = getFirstDayOfMonth(currentMonth);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const blanks = Array.from({ length: firstDay === 0 ? 6 : firstDay - 1 }, (_, i) => i);

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));

  const handleDateSearch = (dateVal) => {
    setFechaBusqueda(dateVal);
    if (!dateVal) return;

    const [year, month, day] = dateVal.split('-');
    const newDate = new Date(Number(year), Number(month) - 1, Number(day), 12, 0, 0);

    setCurrentMonth(newDate);
    setSelectedDate(newDate);
    setShowMobileList(true);
  };

  const handleIrAHoy = () => {
    const hoy = new Date();
    setCurrentMonth(hoy);
    setSelectedDate(hoy);
    setFechaBusqueda('');
    setShowMobileList(true);
  };

  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  const getPedidosForDate = (date) => {
    const targetDateStr = toLocalDateKey(date);

    return pedidos.filter((p) => {
      if (!incluirVitrina && p.tipoPedido === 'VITRINA') return false;
      const pDateStr = toLocalDateKey(p.fechaEntrega);
      return pDateStr === targetDateStr;
    });
  };

  const pedidosSeleccionados = getPedidosForDate(selectedDate);

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const fechaSeleccionadaLimpia = new Date(selectedDate);
  fechaSeleccionadaLimpia.setHours(0, 0, 0, 0);

  const esFechaValidaParaPedido = fechaSeleccionadaLimpia >= hoy;

  const getConfirmacionDetalles = () => {
    if (!confirmModal.pedido) return {};
    const esAntesDeTiempo = new Date() < new Date(confirmModal.pedido.fechaEntrega);

    switch (confirmModal.tipo) {
      case 'entregar':
        return {
          icon: <PackageCheck size={28} className="text-emerald-500 lya:text-lya-primary" />,
          title: 'Marcar como Entregado',
          description: esAntesDeTiempo
            ? 'La fecha agendada para este pedido aún no se cumple. ¿Estás seguro de que ya se entregó al cliente?'
            : '¿Confirmas que este pedido ha sido entregado exitosamente?',
          color: 'bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-primary',
          bgIcon: 'bg-emerald-50 dark:bg-emerald-500/10 lya:bg-lya-primary/10',
        };
      case 'cancelar':
        return {
          icon: <Ban size={28} className="text-red-500" />,
          title: 'Cancelar Pedido',
          description: 'El pedido se marcará como cancelado. Esta acción es definitiva y no se puede deshacer.',
          color: 'bg-red-500 hover:bg-red-600',
          bgIcon: 'bg-red-50 dark:bg-red-500/10',
          requireInput: true,
          inputType: 'text',
          inputPlaceholder: 'Motivo de cancelación (opcional)',
        };
      default:
        return {};
    }
  };

  const detallesConfirmacion = getConfirmacionDetalles();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="h-full w-full flex-1 flex flex-col overflow-hidden bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 transition-colors duration-300 relative"
    >
      {/* HEADER */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6 bg-white dark:bg-gray-900 lya:bg-lya-surface p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0 z-10 relative">
        <div className="flex items-center space-x-4">
          <div className="bg-emerald-500 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md shadow-emerald-500/20 lya:shadow-lya-primary/20">
            <CalendarDays size={28} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight">Agenda</h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
              Calendario de entregas agendadas · Escáner activo
            </p>
          </div>
        </div>

        <div className="w-full lg:w-auto flex flex-wrap items-center gap-2.5">
          {/* Toggle opcional para mostrar/ocultar lotes de vitrina en la agenda */}
          {(totalVitrinaActivos > 0 || incluirVitrina) && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setIncluirVitrina((v) => !v)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition-all ${
                incluirVitrina
                  ? 'bg-amber-500 text-white border-transparent shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
              }`}
            >
              <Store size={15} />
              <span>{incluirVitrina ? 'Mostrando Vitrina' : `Ver Vitrina (${totalVitrinaActivos})`}</span>
            </motion.button>
          )}

          {/* Acceso directo a Etiquetas Carta */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => setLabelsModal({ isOpen: true, initialSelectedIds: [] })}
            className="px-4 py-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 dark:bg-orange-900/25 dark:hover:bg-orange-900/40 lya:bg-lya-primary/15 text-orange-600 dark:text-orange-400 lya:text-lya-primary border border-orange-200/80 dark:border-orange-800/50 font-black text-xs flex items-center gap-1.5 transition-all"
          >
            <ScanBarcode size={16} />
            <span>Etiquetas</span>
          </motion.button>

          <CustomDatePicker
            value={fechaBusqueda}
            onChange={handleDateSearch}
            placeholder="Ir a fecha..."
            align="right"
            showTodayButton={true}
            allowClear={true}
            className="flex-1 sm:flex-initial sm:w-48"
            buttonClassName="!py-2.5 !px-3.5 !bg-gray-50 dark:!bg-gray-800/50 lya:!bg-lya-bg !border-gray-200 dark:!border-gray-700 lya:!border-lya-border/40"
          />
        </div>
      </header>

      {/* CONTENEDOR PRINCIPAL */}
      <div className="flex flex-col lg:flex-row gap-6 flex-1 overflow-hidden min-h-0">

        {/* --- PANEL DE CALENDARIO --- */}
        <div className={`w-full lg:w-7/12 bg-white/40 dark:bg-black/20 lya:bg-lya-surface/40 backdrop-blur-md border border-white/20 dark:border-gray-800 lya:border-lya-border/20 rounded-[2.5rem] p-6 shadow-xl flex flex-col min-h-0 
          ${showMobileList ? 'hidden lg:flex' : 'flex'}`}>

          <div className="flex justify-between items-center mb-6 shrink-0">
            <h2 className="text-2xl font-bold dark:text-white lya:text-lya-text capitalize">
              {meses[currentMonth.getMonth()]} <span className="text-emerald-500 lya:text-lya-primary">{currentMonth.getFullYear()}</span>
            </h2>
            <div className="flex gap-2 items-center">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={handleIrAHoy}
                className="px-4 py-2 mr-1 bg-emerald-100/50 md:hover:bg-emerald-200 dark:bg-emerald-900/30 dark:md:hover:bg-emerald-800/50 lya:bg-lya-primary/10 lya:md:hover:bg-lya-primary/20 text-emerald-700 dark:text-emerald-400 lya:text-lya-primary rounded-xl font-bold text-sm transition-colors shadow-sm"
              >
                Hoy
              </motion.button>
              <motion.button whileTap={{ scale: 0.9 }} onClick={prevMonth} className="p-2 bg-white dark:bg-gray-800 lya:bg-lya-bg rounded-xl shadow-sm md:hover:bg-gray-50 dark:md:hover:bg-gray-700 lya:md:hover:bg-lya-surface transition-colors dark:text-white lya:text-lya-text"><ChevronLeft size={20} /></motion.button>
              <motion.button whileTap={{ scale: 0.9 }} onClick={nextMonth} className="p-2 bg-white dark:bg-gray-800 lya:bg-lya-bg rounded-xl shadow-sm md:hover:bg-gray-50 dark:md:hover:bg-gray-700 lya:md:hover:bg-lya-surface transition-colors dark:text-white lya:text-lya-text"><ChevronRight size={20} /></motion.button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-2 text-center shrink-0">
            {diasSemana.map((d) => <div key={d} className="text-xs font-bold text-gray-400 dark:text-gray-500 lya:text-lya-text/50 uppercase">{d}</div>)}
          </div>

          {/* GRID DE DÍAS */}
          <div className="grid grid-cols-7 gap-2 flex-1 auto-rows-fr overflow-y-auto custom-scrollbar pr-1 min-h-0">
            {blanks.map((b) => <div key={`blank-${b}`} className="rounded-[1.2rem] border border-dashed border-gray-200 dark:border-gray-800/50 lya:border-lya-border/30 opacity-30"></div>)}

            {days.map((day) => {
              const dateOfThisDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
              dateOfThisDay.setHours(0, 0, 0, 0);

              const isSelected = dateOfThisDay.toDateString() === selectedDate.toDateString();
              const isToday = dateOfThisDay.toDateString() === hoy.toDateString();

              const pedidosDelDia = getPedidosForDate(dateOfThisDay);
              const numPedidos = pedidosDelDia.length;

              const isPastEmpty = dateOfThisDay < hoy && numPedidos === 0;

              let indicatorColor = '';
              if (numPedidos > 0 && numPedidos <= 2) indicatorColor = 'bg-emerald-400 shadow-emerald-400/50 lya:bg-lya-secondary lya:shadow-lya-secondary/50';
              if (numPedidos > 2 && numPedidos <= 4) indicatorColor = 'bg-amber-400 shadow-amber-400/50 lya:bg-lya-primary lya:shadow-lya-primary/50';
              if (numPedidos > 4) indicatorColor = 'bg-rose-500 shadow-rose-500/50 lya:bg-rose-500 lya:shadow-rose-500/50';

              return (
                <motion.button
                  key={day}
                  disabled={isPastEmpty}
                  whileTap={!isPastEmpty ? { scale: 0.95 } : {}}
                  onClick={() => {
                    if (!isPastEmpty) {
                      setSelectedDate(dateOfThisDay);
                      setShowMobileList(true);
                    }
                  }}
                  className={`relative flex flex-col items-center p-2 rounded-[1.2rem] border transition-all duration-300 min-h-[4rem] outline-none touch-manipulation
                    ${isPastEmpty
                      ? 'opacity-30 cursor-not-allowed bg-transparent border-transparent grayscale'
                      : isSelected
                        ? 'bg-emerald-500 border-emerald-500 shadow-lg shadow-emerald-500/30 lya:bg-lya-secondary lya:border-lya-secondary lya:shadow-lya-secondary/30 scale-[1.02]'
                        : isToday
                          ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 lya:bg-lya-secondary/10 lya:border-lya-secondary/50'
                          : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 md:hover:border-emerald-300 dark:md:hover:border-emerald-700 lya:bg-lya-surface lya:border-lya-border/30 lya:md:hover:border-lya-secondary/50 md:hover:shadow-sm'
                    }
                  `}
                >
                  <span className={`text-sm font-bold ${isSelected ? 'text-white lya:text-lya-surface' : isToday ? 'text-emerald-600 dark:text-emerald-400 lya:text-lya-secondary' : 'text-gray-700 dark:text-gray-200 lya:text-lya-text'}`}>{day}</span>
                  {numPedidos > 0 && (
                    <div className="mt-auto w-full flex justify-center">
                      <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-sm ${isSelected ? 'bg-white text-emerald-600 lya:bg-lya-surface lya:text-lya-secondary' : `${indicatorColor} text-white`}`}>
                        <Cake size={10} /> {numPedidos}
                      </div>
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* --- LISTA DE PEDIDOS DEL DÍA (AGENDA) --- */}
        <div className={`w-full lg:w-5/12 bg-white/40 dark:bg-black/20 lya:bg-lya-surface/40 backdrop-blur-md border border-white/20 dark:border-gray-800 lya:border-lya-border/20 rounded-[2.5rem] p-6 shadow-xl flex flex-col min-h-0
          ${showMobileList ? 'flex' : 'hidden lg:flex'}`}>

          <div className="mb-4 pb-4 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/30 shrink-0 flex items-start gap-3">
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => setShowMobileList(false)}
              className="lg:hidden mt-0.5 p-2 bg-white dark:bg-gray-800 lya:bg-lya-bg md:hover:bg-gray-50 dark:md:hover:bg-gray-700 lya:md:hover:bg-lya-bg/80 rounded-xl transition-colors text-gray-600 dark:text-gray-300 lya:text-lya-text shadow-sm border border-gray-100 dark:border-gray-700 lya:border-lya-border/30"
            >
              <ChevronLeft size={20} />
            </motion.button>
            <div>
              <h3 className="text-xl font-bold dark:text-white lya:text-lya-text">Agenda del Día</h3>
              <p className="text-sm text-emerald-600 dark:text-emerald-400 lya:text-lya-secondary font-medium capitalize mt-1">
                {selectedDate.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar min-h-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${selectedDate.toDateString()}-${incluirVitrina}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                className="space-y-4 mb-4"
              >
                {pedidosSeleccionados.length === 0 ? (
                  <div className="py-20 flex flex-col items-center justify-center text-gray-400 lya:text-lya-text/40 text-center">
                    <Cake size={48} className="mb-3 opacity-20" />
                    <p className="font-medium">No hay entregas agendadas<br />para este día.</p>
                  </div>
                ) : (
                  pedidosSeleccionados.map((pedido) => {
                    const finanzas = calcularFinanzas(pedido);
                    const isVitrina = pedido.tipoPedido === 'VITRINA';
                    const isActivo = pedido.estado !== 'entregado' && pedido.estado !== 'cancelado';
                    const canWhatsapp = isActivo && hasValidWhatsappPhone(pedido);
                    const catText = Array.isArray(pedido.categoria)
                      ? pedido.categoria.join(' / ')
                      : (pedido.categoria || 'Pastel');

                    const whatsappTitle = !pedido.comprobanteEnviado
                      ? 'Enviar comprobante inicial por WhatsApp'
                      : finanzas.deuda > 0
                        ? 'Recordar entrega y saldo por WhatsApp'
                        : 'Enviar recordatorio de entrega por WhatsApp';

                    let horaStr = '--:--';
                    if (pedido.fechaEntrega) {
                      const rawD = new Date(pedido.fechaEntrega);
                      if (!isNaN(rawD.getTime())) {
                        horaStr = rawD.toLocaleTimeString('es-MX', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                          timeZone: 'America/Mexico_City',
                        });
                      }
                    }

                    return (
                      <motion.div
                        key={pedido.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        onClick={() => abrirDetalles(pedido)}
                        whileTap={{ scale: 0.98 }}
                        className={`cursor-pointer outline-none touch-manipulation p-5 rounded-[1.5rem] bg-white dark:bg-gray-800 lya:bg-lya-surface border shadow-sm flex flex-col gap-3 transition-all md:hover:shadow-md transform-gpu antialiased
                          ${isVitrina
                            ? 'border-amber-300/80 dark:border-amber-700/60'
                            : finanzas.requiereLiquidacionUrgente
                              ? 'border-rose-500/50 bg-rose-50/50 dark:bg-rose-900/10 lya:border-rose-500/50 lya:bg-rose-500/5 md:hover:border-rose-400'
                              : 'border-gray-100 dark:border-gray-700 lya:border-lya-border/40 md:hover:border-emerald-300 lya:md:hover:border-lya-primary/50'
                          }
                        `}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60">{pedido.id}</span>
                              {isVitrina && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500 text-white uppercase tracking-wider">
                                  VITRINA
                                </span>
                              )}
                              {pedido.estado === 'entregado' && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300 uppercase">
                                  ENTREGADO
                                </span>
                              )}
                              {pedido.estado === 'cancelado' && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300 uppercase">
                                  CANCELADO
                                </span>
                              )}
                            </div>
                            <h4 className="font-bold text-gray-800 dark:text-white lya:text-lya-text transition-colors truncate mt-0.5">{pedido.cliente}</h4>
                          </div>
                          <div className="flex items-center gap-1 text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text/80 bg-gray-100 dark:bg-gray-700 lya:bg-lya-bg px-2 py-1 rounded-lg shrink-0">
                            <Clock size={14} className="text-emerald-500 lya:text-lya-secondary" /> {horaStr}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 my-0.5">
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 lya:bg-lya-bg lya:text-lya-text border border-indigo-100 dark:border-indigo-900/50 lya:border-lya-border/40 shadow-sm">
                            {catText}
                          </span>

                          {Array.isArray(pedido.porciones) ? (
                            pedido.porciones.map((p, i) => (
                              <span key={i} className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 lya:bg-lya-bg lya:text-lya-text border border-amber-100 dark:border-amber-900/40 lya:border-lya-border/40 shadow-sm">
                                {p}
                              </span>
                            ))
                          ) : pedido.porciones && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 lya:bg-lya-bg lya:text-lya-text border border-amber-100 dark:border-amber-900/40 lya:border-lya-border/40 shadow-sm">
                              {pedido.porciones}
                            </span>
                          )}

                          {Array.isArray(pedido.saborPan) ? (
                            pedido.saborPan.map((s, i) => (
                              <span key={i} className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-950/30 dark:text-purple-400 lya:bg-lya-bg lya:text-lya-text border border-purple-100 dark:border-purple-900/40 lya:border-lya-border/40 shadow-sm">
                                {s}
                              </span>
                            ))
                          ) : pedido.saborPan && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-950/30 dark:text-purple-400 lya:bg-lya-bg lya:text-lya-text border border-purple-100 dark:border-purple-900/40 lya:border-lya-border/40 shadow-sm">
                              {pedido.saborPan}
                            </span>
                          )}
                        </div>

                        {pedido.descripcion && (
                          <p className="text-sm text-gray-600 dark:text-gray-400 lya:text-lya-text/70 line-clamp-2 italic">
                            "{pedido.descripcion}"
                          </p>
                        )}

                        <div className="pt-3 border-t border-gray-100 dark:border-gray-700 lya:border-lya-border/30 flex justify-between items-center mt-auto">
                          {finanzas.estaLiquidado ? (
                            <span className="text-xs font-bold text-emerald-500 lya:text-lya-secondary flex items-center gap-1"><CheckCircle2 size={14} /> Liquidado</span>
                          ) : (
                            <span className={`text-xs font-bold flex items-center gap-1 ${finanzas.requiereLiquidacionUrgente ? 'text-rose-500' : 'text-amber-500 lya:text-lya-primary'}`}>
                              {finanzas.requiereLiquidacionUrgente && <AlertCircle size={14} className="animate-pulse" />} Resta: ${finanzas.deuda.toFixed(2)}
                            </span>
                          )}

                          <div className="flex gap-2">
                            {canWhatsapp && (
                              <motion.button
                                whileTap={{ scale: 0.9 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickWhatsappReminder(pedido, finanzas);
                                }}
                                className="relative p-2 bg-[#25D366]/15 md:hover:bg-[#25D366]/25 text-[#25D366] rounded-xl transition-colors"
                                title={whatsappTitle}
                              >
                                <MessageCircle size={16} />
                                {!pedido.comprobanteEnviado && (
                                  <span
                                    className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white dark:ring-gray-800"
                                    aria-hidden="true"
                                  />
                                )}
                              </motion.button>
                            )}
                            <div className="p-2 bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text rounded-xl" title="Ver Detalles">
                              <Eye size={16} />
                            </div>
                            <motion.button
                              whileTap={{ scale: 0.9 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirTicket(pedido);
                              }}
                              className="p-2 bg-blue-50 md:hover:bg-blue-100 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 lya:bg-lya-secondary/10 lya:text-lya-secondary rounded-xl transition-colors"
                              title="Ver Ticket"
                            >
                              <FileText size={16} />
                            </motion.button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {esFechaValidaParaPedido && (
            <div className="pt-4 border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 shrink-0">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => abrirModalNuevoPedido(selectedDate)}
                className="w-full py-4 bg-emerald-500 md:hover:bg-emerald-600 lya:bg-lya-primary lya:md:hover:bg-lya-primary/90 text-white lya:text-lya-surface font-bold rounded-[1.2rem] shadow-lg shadow-emerald-500/30 lya:shadow-lya-primary/30 transition-transform flex items-center justify-center gap-2"
              >
                <Plus size={18} strokeWidth={2.5} /> Crear Pedido Aquí
              </motion.button>
            </div>
          )}
        </div>
      </div>

      {/* CÁPSULA NEO-BENTO DE ÉXITO */}
      <AnimatePresence>
        {successScreen?.isOpen && (
          <div className="fixed top-8 left-0 right-0 z-[9999] flex justify-center pointer-events-none px-4">
            <motion.div
              initial={{ opacity: 0, y: -50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="bg-white dark:bg-gray-900 lya:bg-lya-surface text-gray-800 dark:text-white lya:text-lya-text px-6 py-4 rounded-full shadow-2xl flex items-center gap-3 font-bold border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 pointer-events-auto"
            >
              <div className="bg-emerald-100 dark:bg-emerald-500/20 lya:bg-lya-primary/20 p-1.5 rounded-full shrink-0">
                <CheckCircle2 size={20} className="text-emerald-500 lya:text-lya-primary" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm">{successScreen.title || 'Acción exitosa'}</span>
                {successScreen.subtitle && <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 leading-none mt-0.5">{successScreen.subtitle}</span>}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL DE CONFIRMACIÓN (ENTREGAR / CANCELAR) */}
      <AnimatePresence>
        {confirmModal.isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 lya:bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-3xl p-8 w-full max-w-sm shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/30"
            >
              <div className="flex flex-col items-center text-center mb-6">
                <div className={`p-4 rounded-full mb-4 ${detallesConfirmacion.bgIcon}`}>
                  {detallesConfirmacion.icon}
                </div>
                <h3 className="text-xl font-bold text-gray-800 dark:text-white lya:text-lya-text mb-2">{detallesConfirmacion.title}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 lya:text-lya-text/60">{detallesConfirmacion.description}</p>

                {detallesConfirmacion.requireInput && (
                  <div className="w-full mt-4 mb-2">
                    <input
                      type={detallesConfirmacion.inputType || 'text'}
                      value={modalInputValue}
                      onChange={(e) => setModalInputValue(e.target.value)}
                      placeholder={detallesConfirmacion.inputPlaceholder}
                      className="w-full bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-800 dark:text-gray-200 lya:text-lya-text text-sm rounded-xl py-3 px-4 outline-none focus:ring-2 focus:ring-red-500/50 transition-all border border-gray-200 dark:border-gray-700 lya:border-lya-border/50 text-center font-medium shadow-inner"
                    />
                  </div>
                )}

                {new Date() < new Date(confirmModal.pedido?.fechaEntrega) && confirmModal.tipo === 'entregar' && (
                  <div className="mt-4 flex items-start gap-2 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-500 p-3 rounded-xl text-left border border-amber-200 dark:border-amber-500/30">
                    <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                    <span className="text-xs font-medium">Nota: Este pedido estaba programado para el {new Date(confirmModal.pedido?.fechaEntrega).toLocaleDateString('es-MX', { weekday: 'short', month: 'short', day: 'numeric' })}.</span>
                  </div>
                )}
              </div>
              <div className="flex gap-3">
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    setModalInputValue('');
                    cerrarConfirmacion();
                  }}
                  disabled={isSubmitting}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 lya:bg-lya-bg lya:hover:bg-lya-bg/80 text-gray-700 dark:text-gray-300 lya:text-lya-text/80 font-bold py-3 rounded-xl transition-colors"
                >
                  Volver
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={async () => {
                    if (lockRef.current) return;
                    lockRef.current = true;

                    let reason = undefined;
                    if (detallesConfirmacion.requireInput) {
                      reason = modalInputValue.trim() !== '' ? modalInputValue.trim() : 'Cancelado desde POS';
                    }
                    try {
                      await Promise.resolve(ejecutarAccionConfirmada(reason));
                      setModalInputValue('');
                    } finally {
                      setTimeout(() => { lockRef.current = false; }, 1000);
                    }
                  }}
                  disabled={isSubmitting}
                  className={`flex-1 text-white lya:text-lya-surface font-bold py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 ${isSubmitting ? 'opacity-50 cursor-not-allowed' : 'md:hover:-translate-y-0.5'} ${detallesConfirmacion.color}`}
                >
                  {isSubmitting ? <><Loader2 className="animate-spin" size={18} /><span>Procesando</span></> : 'Confirmar'}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL DE ABONO (COBRO PARCIAL O LIQUIDACIÓN) */}
      <AnimatePresence>
        {abonoModal.isOpen && abonoModal.pedido && (() => {
          const p = abonoModal.pedido;
          const fin = calcularFinanzas(p);

          const costoFormat = (parseFloat(p.costoTotal) || 0).toFixed(2);
          const montoIngresadoNum = parseFloat(abonoForm.monto) || 0;
          const recibidoNum = parseFloat(abonoForm.recibido) || 0;

          const mostrarCambio = abonoForm.metodo === 'efectivo' && recibidoNum > 0;
          const cambio = Math.max(recibidoNum - montoIngresadoNum, 0);

          const submitPago = async (e) => {
            e.preventDefault();
            if (lockRef.current) return;
            lockRef.current = true;
            try {
              await Promise.resolve(registrarAbono(p.id, abonoForm.monto, abonoForm.metodo));
            } finally {
              setTimeout(() => { lockRef.current = false; }, 1000);
            }
          };

          const isMontoAbonoInvalido = montoIngresadoNum <= 0 || montoIngresadoNum > fin.deuda;
          const isRecibidoInvalido = abonoForm.metodo === 'efectivo' && recibidoNum < montoIngresadoNum;
          const isAbonoSubmitDisabled = isSubmitting || isMontoAbonoInvalido || isRecibidoInvalido;

          return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 lya:bg-black/50 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] w-full max-w-lg shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 overflow-hidden flex flex-col max-h-[90vh]"
              >
                <div className="p-6 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/30 lya:bg-lya-bg/50">
                  <div>
                    <h3 className="text-xl font-bold text-gray-800 dark:text-white lya:text-lya-text">Registrar Pago</h3>
                    <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400 lya:text-lya-secondary">Cliente: {p.cliente}</p>
                  </div>
                  <motion.button whileTap={{ scale: 0.95 }} onClick={() => setAbonoModal({ isOpen: false, pedido: null })} className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white lya:text-lya-text/50 bg-white dark:bg-gray-800 lya:bg-lya-bg rounded-full shadow-sm transition-colors">
                    <X size={20} />
                  </motion.button>
                </div>

                <div className="p-6 overflow-y-auto custom-scrollbar">
                  <div className="grid grid-cols-3 gap-3 mb-6">
                    <div className="bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg p-3 rounded-2xl text-center border border-gray-100 dark:border-gray-700 lya:border-lya-border/40">
                      <span className="block text-[10px] uppercase font-bold text-gray-400 lya:text-lya-text/50 mb-1">Total</span>
                      <span className="font-bold text-gray-800 dark:text-white lya:text-lya-text">${costoFormat}</span>
                    </div>
                    <div className="bg-emerald-50 dark:bg-emerald-500/10 lya:bg-lya-primary/10 p-3 rounded-2xl text-center border border-emerald-100 dark:border-emerald-500/20 lya:border-lya-primary/20">
                      <span className="block text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 lya:text-lya-primary mb-1">Abonado</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300 lya:text-lya-primary">${fin.totalPagado.toFixed(2)}</span>
                    </div>
                    <div className="bg-rose-50 dark:bg-rose-500/10 p-3 rounded-2xl text-center border border-rose-100 dark:border-rose-500/20 lya:border-rose-500/20">
                      <span className="block text-[10px] uppercase font-bold text-rose-600 dark:text-rose-400 lya:text-rose-500 mb-1">Resta</span>
                      <span className="font-bold text-rose-700 dark:text-rose-300 lya:text-rose-600">${fin.deuda.toFixed(2)}</span>
                    </div>
                  </div>

                  <form id="calendarAbonoForm" onSubmit={submitPago} className="space-y-6">
                    <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 rounded-2xl p-5 space-y-4">
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <label className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 uppercase">Monto a Abonar</label>
                          <motion.button whileTap={{ scale: 0.95 }} type="button" onClick={() => setAbonoForm({ ...abonoForm, monto: fin.deuda.toString() })} className="text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 lya:bg-lya-secondary/20 lya:text-lya-secondary px-2 py-1 rounded-md transition-colors hover:bg-emerald-200">Liquidar Restante</motion.button>
                        </div>
                        <div className="relative">
                          <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                          <input type="number" required min="1" max={fin.deuda} step="0.01" placeholder="0.00" value={abonoForm.monto} onChange={(e) => setAbonoForm({ ...abonoForm, monto: e.target.value })} className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/50 rounded-xl pl-12 pr-4 py-3 text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-secondary/30 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 block ml-1">Selecciona Método</label>
                      <div className="grid grid-cols-2 gap-3">
                        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => setAbonoForm({ ...abonoForm, metodo: 'efectivo' })}
                          className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-colors ${abonoForm.metodo === 'efectivo' ? 'border-emerald-500 bg-emerald-500/10 lya:border-lya-primary lya:bg-lya-primary/10 shadow-sm' : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/40 bg-white dark:bg-gray-800 lya:bg-lya-surface hover:border-gray-300'}`}>
                          <Banknote size={24} className={`mb-1.5 ${abonoForm.metodo === 'efectivo' ? 'text-emerald-500 lya:text-lya-primary' : 'text-gray-400'}`} />
                          <span className={`text-[11px] font-bold ${abonoForm.metodo === 'efectivo' ? 'text-gray-900 dark:text-white' : 'text-gray-400'}`}>Efectivo</span>
                        </motion.button>

                        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => setAbonoForm({ ...abonoForm, metodo: 'transferencia' })}
                          className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-colors ${abonoForm.metodo === 'transferencia' ? 'border-purple-500 bg-purple-500/10 shadow-sm' : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/40 bg-white dark:bg-gray-800 lya:bg-lya-surface hover:border-gray-300'}`}>
                          <Smartphone size={24} className={`mb-1.5 ${abonoForm.metodo === 'transferencia' ? 'text-purple-500' : 'text-gray-400'}`} />
                          <span className={`text-[11px] font-bold ${abonoForm.metodo === 'transferencia' ? 'text-gray-900 dark:text-white' : 'text-gray-400'}`}>Transferencia</span>
                        </motion.button>
                      </div>

                      <AnimatePresence mode="wait">
                        {abonoForm.metodo === 'efectivo' && (
                          <motion.div key="panel-efectivo" initial={{ opacity: 0, height: 0, y: -10 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0, y: -10 }} transition={{ duration: 0.3, ease: 'easeInOut' }} className="overflow-hidden mt-4 space-y-4">
                            <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 rounded-2xl p-4">
                              <label className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 uppercase mb-2 block">Efectivo Recibido (Para calcular cambio)</label>
                              <div className="relative">
                                <Wallet className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                                <input type="number" min={abonoForm.monto || 0} step="0.01" placeholder="Ej: 500" value={abonoForm.recibido} onChange={(e) => setAbonoForm({ ...abonoForm, recibido: e.target.value })} className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/50 rounded-xl pl-12 pr-4 py-3 text-lg font-bold text-gray-800 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-secondary/30 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                              </div>

                              <div className="flex gap-2 mt-3 overflow-x-auto custom-scrollbar pb-1">
                                <motion.button whileTap={{ scale: 0.95 }} type="button" onClick={() => setAbonoForm({ ...abonoForm, recibido: (parseFloat(abonoForm.monto) || 0).toString() })} className="px-4 py-2 bg-emerald-500/10 lya:bg-lya-secondary/10 text-emerald-600 lya:text-lya-secondary border border-emerald-500/20 lya:border-lya-secondary/20 rounded-lg text-xs font-black whitespace-nowrap active:scale-95 transition-transform">
                                  Exacto
                                </motion.button>
                                {[50, 100, 200, 500, 1000].filter((v) => v > (parseFloat(abonoForm.monto) || 0)).map((val) => (
                                  <motion.button whileTap={{ scale: 0.95 }} type="button" key={val} onClick={() => setAbonoForm({ ...abonoForm, recibido: val.toString() })} className="px-4 py-2 bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-700 dark:text-gray-300 lya:text-lya-text border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 rounded-lg text-xs font-bold whitespace-nowrap hover:bg-gray-100 dark:hover:bg-gray-700 shadow-sm active:scale-95 transition-transform">
                                    ${val}
                                  </motion.button>
                                ))}
                              </div>
                            </div>

                            <AnimatePresence>
                              {mostrarCambio && (
                                <motion.div initial={{ opacity: 0, scale: 0.9, height: 0 }} animate={{ opacity: 1, scale: 1, height: 'auto' }} exit={{ opacity: 0, scale: 0.9, height: 0 }} className="overflow-hidden mt-3">
                                  <div className="flex justify-between items-center p-4 bg-emerald-50 dark:bg-emerald-900/20 lya:bg-lya-primary/10 rounded-[1.5rem] border border-emerald-200 dark:border-emerald-800/50 lya:border-lya-primary/30">
                                    <div className="flex items-center gap-2.5">
                                      <div className="bg-emerald-100 dark:bg-emerald-900/50 lya:bg-lya-primary/20 p-2 rounded-xl">
                                        <Calculator size={20} className="text-emerald-600 dark:text-emerald-400 lya:text-lya-primary" />
                                      </div>
                                      <span className="font-black text-xs sm:text-sm uppercase tracking-widest text-emerald-800 dark:text-emerald-300 lya:text-lya-text">Cambio:</span>
                                    </div>
                                    <span className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400 lya:text-lya-primary">
                                      ${cambio >= 0 ? cambio.toFixed(2) : '0.00'}
                                    </span>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </motion.div>
                        )}

                        {abonoForm.metodo === 'transferencia' && transferInfo?.bank_accounts && (
                          <motion.div key="panel-transferencia" initial={{ opacity: 0, height: 0, y: -10 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0, y: -10 }} transition={{ duration: 0.3, ease: 'easeInOut' }} className="overflow-hidden mt-4">
                            {transferInfo?.whatsapp_number && (
                              <div className="mb-4 bg-purple-500/10 border border-purple-500/20 rounded-2xl p-4 flex gap-3 shadow-sm">
                                <div className="bg-purple-500/20 p-2.5 rounded-xl shrink-0 h-fit">
                                  <MessageCircle size={24} className="text-purple-600 dark:text-purple-400" />
                                </div>
                                <div>
                                  <h4 className="text-[11px] font-black text-purple-800 dark:text-purple-300 uppercase tracking-widest mb-1">Aviso para el Staff</h4>
                                  <p className="text-xs text-purple-700 dark:text-purple-400 font-medium leading-relaxed">Pide al cliente que envíe el comprobante al <b className="text-purple-900 dark:text-purple-200">{transferInfo.whatsapp_number}</b> o que te lo muestre en pantalla.</p>
                                </div>
                              </div>
                            )}

                            <div className="flex gap-3 overflow-x-auto custom-scrollbar pt-2 pb-2 px-1">
                              {transferInfo.bank_accounts.map((acc) => (
                                <div key={acc.id} className="min-w-[85%] sm:min-w-[280px] p-5 bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/50 rounded-[1.5rem] shrink-0 shadow-sm flex flex-col justify-between">
                                  <div className="flex items-center gap-2 mb-3">
                                    <Smartphone className="text-purple-600 dark:text-purple-400" size={18} />
                                    <span className="font-black text-xs text-purple-800 dark:text-purple-300 uppercase">{acc.bank_name}</span>
                                  </div>

                                  <div className="space-y-2">
                                    {acc.account_holder && (
                                      <div className="flex justify-between items-center">
                                        <span className="text-[10px] text-purple-400 font-bold uppercase shrink-0 mr-2">Titular:</span>
                                        <span className="text-sm font-black text-purple-900 dark:text-white truncate" title={acc.account_holder}>{acc.account_holder}</span>
                                      </div>
                                    )}
                                    {acc.account_number && (
                                      <div className="flex justify-between items-center border-t border-purple-200/50 dark:border-purple-700/50 pt-2 mt-2">
                                        <span className="text-[10px] text-purple-400 font-bold uppercase shrink-0 mr-2">Cuenta/Tarjeta:</span>
                                        <span className="text-sm font-mono font-black text-purple-900 dark:text-white tracking-wider">{acc.account_number}</span>
                                      </div>
                                    )}
                                    {acc.clabe && (
                                      <div className="flex justify-between items-center">
                                        <span className="text-[10px] text-purple-400 font-bold uppercase shrink-0 mr-2">CLABE:</span>
                                        <span className="text-sm font-mono font-black text-purple-900 dark:text-white tracking-wider">{acc.clabe}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </form>
                </div>

                <div className="p-6 border-t border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-white dark:bg-gray-900 lya:bg-lya-surface shrink-0">
                  <motion.button whileTap={{ scale: 0.95 }} type="submit" form="calendarAbonoForm" disabled={isAbonoSubmitDisabled} className={`w-full bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-secondary lya:hover:bg-lya-secondary/90 text-white lya:text-lya-surface font-bold py-4 rounded-xl shadow-lg shadow-emerald-500/30 lya:shadow-lya-secondary/30 transition-all flex items-center justify-center gap-2 ${isAbonoSubmitDisabled ? 'opacity-70 cursor-not-allowed' : 'md:hover:-translate-y-0.5'}`}>
                    {isSubmitting ? (
                      <><Loader2 className="animate-spin" size={20} /> Procesando pago...</>
                    ) : isMontoAbonoInvalido ? (
                      'Monto a abonar inválido'
                    ) : isRecibidoInvalido ? (
                      'Efectivo recibido insuficiente'
                    ) : (
                      <><CheckCircle2 size={20} /> Confirmar Pago</>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      <NuevoPedidoModal isOpen={isModalOpen} onClose={cerrarModalNuevoPedido} onSave={guardarPedido} fechaPredefinida={fechaPredefinida} pedidoAEditar={pedidoAEditar} isSubmitting={isSubmitting} />

      <RefundConfirmModal
        isOpen={refundConfirmModal.isOpen}
        devolucion={refundConfirmModal.devolucion}
        onClose={() => setRefundConfirmModal({ isOpen: false, datosPedido: null, devolucion: 0 })}
        onConfirm={confirmarReembolso}
        isSubmitting={isSubmitting}
      />

      <AnimatePresence>
        {labelsModal.isOpen && (
          <PasteleriaLabelsModal
            isOpen={labelsModal.isOpen}
            onClose={() => setLabelsModal({ isOpen: false, initialSelectedIds: [] })}
            pedidos={pedidos}
            onOrdersChanged={() => loadPedidos(false)}
            showToast={showToast}
            initialSelectedIds={labelsModal.initialSelectedIds}
          />
        )}
      </AnimatePresence>

      <div className="relative z-[9999]">
        <TicketPasteleriaModal
          isOpen={ticketModal.isOpen}
          onClose={cerrarTicket}
          pedido={ticketModal.pedido}
          calcularFinanzas={calcularFinanzas}
          onWhatsappSent={marcarComprobanteEnviado}
        />
      </div>

      <DetallePedidoModal
        isOpen={detalleModal.isOpen}
        onClose={cerrarDetalles}
        pedido={detalleModal.pedido}
        onEdit={iniciarEdicion}
        onAbonar={abrirModalAbono}
        onEntregar={(p) => pedirConfirmacion(p, 'entregar')}
        onCancelar={(p) => pedirConfirmacion(p, 'cancelar')}
        onCobrarYEntregar={cobrarYEntregarPedido}
        onOpenTicket={abrirTicket}
        onOpenLabels={(p) => {
          cerrarDetalles();
          setLabelsModal({ isOpen: true, initialSelectedIds: [p.id] });
        }}
        onWhatsappSent={marcarComprobanteEnviado}
        calcularFinanzas={calcularFinanzas}
        isSubmitting={isSubmitting}
      />
    </motion.div>
  );
}