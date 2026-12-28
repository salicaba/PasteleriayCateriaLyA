// src/modules/pasteleria/views/PasteleriaDashboard.jsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { 
  CalendarClock, Plus, Search, CheckCircle2, AlertTriangle, Wallet, Banknote,
  DollarSign, X, FileText, ShoppingBasket, ClockAlert, PackageCheck, Ban, Smartphone, 
  MessageCircle, Loader2, Trash2, Calculator, Flame, Timer, CalendarDays,
  PackageX, Receipt, CalendarCheck, ScanBarcode, Store
} from 'lucide-react';
import { usePedidosController } from '../controllers/usePedidosController';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import {
  hasValidWhatsappPhone,
  extractValidMexicoPhone,
  resolvePasteleriaWhatsappMode,
  buildPasteleriaWhatsappMessage,
  openPasteleriaWhatsapp,
} from '../utils/pasteleriaWhatsapp';
import NuevoPedidoModal from './NuevoPedidoModal';
import TicketPasteleriaModal from './TicketPasteleriaModal';
import DetallePedidoModal from './DetallePedidoModal';
import RefundConfirmModal from './RefundConfirmModal';
import { PasteleriaLabelsModal } from './PasteleriaLabelsModal';
import client from '../../../api/client';

// --- COMPONENTE INTERNO: CLON EXACTO DE StatCard (CAFETERÍA) ---
const KpiCard = ({ title, value, icon: Icon, themeColor, isActive, onClick }) => {
  const colors = {
    blue: { border: "border-blue-500 lya:border-blue-400", bg: "bg-blue-500", text: "text-blue-500" },
    orange: { border: "border-orange-500 lya:border-orange-400", bg: "bg-orange-500", text: "text-orange-500" },
    emerald: { border: "border-[#24d366] lya:border-emerald-400", bg: "bg-[#24d366]", text: "text-[#24d366]" },
    red: { border: "border-red-500 lya:border-red-400", bg: "bg-red-500", text: "text-red-500" }
  };

  const style = colors[themeColor];

  return (
    <motion.div 
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={`bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-2xl p-4 sm:p-5 shadow-sm border-l-4 flex justify-between items-center cursor-pointer transition-all duration-300 md:hover:shadow-md ${style.border} ${isActive ? 'ring-1 ring-gray-200 dark:ring-gray-700 lya:ring-lya-border/50 shadow-md opacity-100 scale-[1.02]' : 'opacity-70 md:hover:opacity-100'}`}
    >
      <div>
        <p className="text-[10px] font-black text-gray-400 dark:text-gray-500 lya:text-lya-text/60 uppercase tracking-widest mb-1">{title}</p>
        <h3 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text">{value}</h3>
      </div>
      <div className={`p-2 sm:p-3 rounded-xl bg-opacity-10 dark:bg-opacity-20 lya:bg-opacity-20 ${style.bg}`}>
        <Icon size={24} className={style.text} />
      </div>
    </motion.div>
  );
};
// -----------------------------------------------------------------

const PasteleriaLoader = () => (
  <div className="h-full w-full flex-1 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg relative z-10 transition-colors duration-300">
    <motion.div
      animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
      transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
      className="w-24 h-24 bg-white dark:bg-gray-900 rounded-[2.5rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-800"
    >
      <ShoppingBasket size={40} className="text-emerald-500 lya:text-lya-primary" />
    </motion.div>
    <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
      Cargando Pedidos
    </h2>
    <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2">
      <Loader2 size={16} className="animate-spin text-emerald-500 lya:text-lya-primary" /> Sincronizando datos...
    </p>
  </div>
);

export default function PasteleriaDashboard() {
  const { 
    pedidos, 
    pedidosFiltrados, conteos, loading, loadPedidos,
    activeTab, setActiveTab,
    originFilter, setOriginFilter,
    searchQuery, setSearchQuery,
    isModalOpen, abrirModalNuevoPedido, cerrarModalNuevoPedido, fechaPredefinida,
    abonoModal, setAbonoModal, abonoForm, setAbonoForm, abrirModalAbono, 
    ticketModal, abrirTicket, cerrarTicket,
    confirmModal, pedirConfirmacion, cerrarConfirmacion, ejecutarAccionConfirmada,
    detalleModal, abrirDetalles, cerrarDetalles, abrirPedidoPorCodigo,
    pedidoAEditar, iniciarEdicion,               
    calcularFinanzas, guardarPedido, registrarAbono, cobrarYEntregarPedido,
    marcarComprobanteEnviado,
    successScreen, 
    isSubmitting,
    refundConfirmModal, setRefundConfirmModal, confirmarReembolso
  } = usePedidosController();

  const [transferInfo, setTransferInfo] = useState(null);
  const [showCancelados, setShowCancelados] = useState(false);
  const [showEntregados, setShowEntregados] = useState(false);
  const [modalInputValue, setModalInputValue] = useState('');

  // Estado del Modal de Etiquetas y Lotes de Vitrina
  const [labelsModal, setLabelsModal] = useState({ isOpen: false, initialSelectedIds: [] });

  const lockRef = useRef(false);
  const whatsappLockRef = useRef(false);

  const showToast = useCallback((msg, type = 'success') => {
    if (type === 'error') toast.error(msg);
    else if (type === 'warning') toast(msg, { icon: '⚠️' });
    else toast.success(msg);
  }, []);

  // Precargar datos bancarios una vez al entrar para que el envío por WhatsApp abra al instante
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

  // ESCÁNER DE CÓDIGO DE BARRAS PARA PASTELERÍA (PED-...)
  const isScannerEnabled =
    !loading &&
    !isSubmitting &&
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
          .then(res => { if (res.data) setTransferInfo(res.data); })
          .catch(err => console.error("Error al cargar datos bancarios:", err));
      }
    }
  }, [abonoModal.isOpen, abonoForm.metodo]);

  const hudMetrics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const dayAfterTomorrow = new Date(today);
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2);

    const next7Days = new Date(today);
    next7Days.setDate(next7Days.getDate() + 7);

    let hoy = 0;
    let manana = 0;
    let proximos7 = 0;

    (pedidos || []).forEach(p => {
      if (p.estado === 'entregado' || p.estado === 'cancelado') return;
      
      const fechaEntrega = new Date(p.fechaEntrega);
      
      if (fechaEntrega < today) return; 
      
      if (fechaEntrega >= today && fechaEntrega < tomorrow) {
        hoy++;
      } else if (fechaEntrega >= tomorrow && fechaEntrega < dayAfterTomorrow) {
        manana++;
      }
      
      if (fechaEntrega >= tomorrow && fechaEntrega <= next7Days) {
        proximos7++;
      }
    });

    return { hoy, manana, proximos7, today, tomorrow, dayAfterTomorrow };
  }, [pedidos]);

  // Conteos de Origen (Todos / Encargos / Vitrina) estrictamente por pestaña activa (Activos / Atrasados)
  const tabOriginCounts = useMemo(() => {
    let sourceList;

    if (originFilter === 'ALL') {
      sourceList = pedidosFiltrados || [];
    } else {
      const now = new Date();
      const q = searchQuery.trim().toLowerCase();

      sourceList = (pedidos || []).filter((p) => {
        if (q) {
          const catStr = Array.isArray(p.categoria)
            ? p.categoria.join(' ')
            : String(p.categoria || '');
          const tamStr = Array.isArray(p.porciones)
            ? p.porciones.join(' ')
            : String(p.porciones || '');
          const sabStr = Array.isArray(p.saborPan)
            ? p.saborPan.join(' ')
            : String(p.saborPan || '');
          const haystack = `${p.id || ''} ${p.cliente || ''} ${p.telefono || ''} ${catStr} ${tamStr} ${sabStr} ${p.descripcion || ''}`.toLowerCase();
          return haystack.includes(q);
        }

        const esEntregado = p.estado === 'entregado';
        const esCancelado = p.estado === 'cancelado';
        const fechaEntrega = new Date(p.fechaEntrega);

        if (activeTab === 'atrasados') {
          return !esEntregado && !esCancelado && fechaEntrega < now;
        }
        return !esEntregado && !esCancelado && fechaEntrega >= now;
      });
    }

    let encargos = 0;
    let vitrina = 0;

    sourceList.forEach((p) => {
      if (p.tipoPedido === 'VITRINA') vitrina += 1;
      else encargos += 1;
    });

    return {
      total: sourceList.length,
      encargos,
      vitrina,
    };
  }, [pedidos, pedidosFiltrados, originFilter, activeTab, searchQuery]);

  // Métricas inteligentes que separan "Valor del Pedido" vs "Dinero Real en Caja Hoy"
  const panelSummaryMetrics = useMemo(() => {
    const hoyStr = new Date().toDateString();
    const totalPedidos = pedidosFiltrados.length;
    const valorPedidos = pedidosFiltrados.reduce(
      (sum, p) => sum + (parseFloat(p.costoTotal) || 0),
      0
    );

    let cajaAfectadaCancelados = 0;
    let cobradoHoyEntregados = 0;
    let abonadoAntesEntregados = 0;

    pedidosFiltrados.forEach(p => {
      const abonosList = Array.isArray(p.abonos) ? p.abonos : [];
      const pagadoTotalPedido = abonosList.reduce((s, ab) => s + (parseFloat(ab.monto) || 0), 0);
      cajaAfectadaCancelados += Math.max(0, pagadoTotalPedido);

      abonosList.forEach(ab => {
        const montoAb = parseFloat(ab.monto) || 0;
        if (ab.fecha && new Date(ab.fecha).toDateString() === hoyStr) {
          cobradoHoyEntregados += montoAb;
        } else {
          abonadoAntesEntregados += montoAb;
        }
      });
    });

    const sinCobrarCancelados = Math.max(0, valorPedidos - cajaAfectadaCancelados);

    return {
      totalPedidos,
      valorPedidos,
      cajaAfectadaCancelados,
      sinCobrarCancelados,
      cobradoHoyEntregados: Math.max(0, cobradoHoyEntregados),
      abonadoAntesEntregados: Math.max(0, abonadoAntesEntregados)
    };
  }, [pedidosFiltrados]);

  if (loading) return <PasteleriaLoader />; 

  const getConfirmacionDetalles = () => {
    if (!confirmModal.pedido) return {};
    const esAntesDeTiempo = new Date() < new Date(confirmModal.pedido.fechaEntrega);

    switch(confirmModal.tipo) {
      case 'entregar':
        return {
          icon: <PackageCheck size={28} className="text-emerald-500 lya:text-lya-primary" />,
          title: 'Marcar como Entregado',
          description: esAntesDeTiempo ? 'La fecha agendada para este pedido aún no se cumple. ¿Estás seguro de que ya se entregó al cliente?' : '¿Confirmas que este pedido ha sido entregado exitosamente?',
          color: 'bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-primary',
          bgIcon: 'bg-emerald-50 dark:bg-emerald-500/10 lya:bg-lya-primary/10'
        };
      case 'cancelar':
        return {
          icon: <Ban size={28} className="text-red-500 lya:text-red-500" />,
          title: 'Cancelar Pedido',
          description: 'El pedido se marcará como cancelado. Esta acción es definitiva y no se puede deshacer.',
          color: 'bg-red-500 hover:bg-red-600',
          bgIcon: 'bg-red-50 dark:bg-red-500/10',
          requireInput: true,
          inputType: 'text',
          inputPlaceholder: 'Motivo de cancelación (opcional)'
        };
      default: return {};
    }
  };

  const detallesModal = getConfirmacionDetalles();

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="h-full w-full flex-1 flex flex-col overflow-hidden bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 transition-colors duration-300"
    >
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6 bg-white dark:bg-gray-900 lya:bg-lya-surface p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0 z-10 relative">
        <div className="flex items-center space-x-4">
          <div className="bg-emerald-500 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md shadow-emerald-500/20 lya:shadow-lya-primary/20">
            <ShoppingBasket size={28} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight">Pedidos</h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">Gestión general de producción · Escáner activo</p>
          </div>
        </div>
        
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 lya:text-lya-text/40" size={17} />
            <input
              type="text"
              placeholder="Buscar o escanear PED-..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  const candidate = searchQuery.trim().toUpperCase().replace(/['´]/g, '-');
                  if (candidate.startsWith('PED-') || /^\d{7,}$/.test(candidate)) {
                    e.preventDefault();
                    setSearchQuery('');
                    abrirPedidoPorCodigo(candidate);
                  }
                }
              }}
              className="w-full bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 rounded-xl pl-10 pr-9 py-3 text-sm font-normal text-gray-800 dark:text-white lya:text-lya-text placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-gray-500 lya:placeholder:text-lya-text/40 outline-none focus:ring-2 focus:ring-emerald-500/20 lya:focus:ring-lya-primary/30 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 md:hover:text-gray-600 dark:md:hover:text-gray-200 lya:text-lya-text/40 lya:md:hover:text-lya-text rounded-full transition-colors"
                title="Limpiar búsqueda"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* BOTÓN: ETIQUETAS Y LOTES DE VITRINA */}
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => setLabelsModal({ isOpen: true, initialSelectedIds: [] })}
            className="w-full sm:w-auto bg-orange-50 hover:bg-orange-100 dark:bg-orange-900/25 dark:hover:bg-orange-900/40 lya:bg-lya-primary/15 lya:hover:bg-lya-primary/25 text-orange-600 dark:text-orange-400 lya:text-lya-primary border border-orange-200/80 dark:border-orange-800/50 lya:border-lya-primary/30 px-5 py-3 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <ScanBarcode size={19} />
            <span>Etiquetas</span>
          </motion.button>

          <motion.button 
            whileTap={{ scale: 0.95 }}
            onClick={() => abrirModalNuevoPedido()} 
            className="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-secondary lya:hover:bg-lya-secondary/90 text-white lya:text-lya-surface px-6 py-3 rounded-xl font-bold shadow-md shadow-emerald-500/30 lya:shadow-lya-secondary/30 transform md:hover:-translate-y-0.5 transition-all flex items-center justify-center space-x-2 whitespace-nowrap"
          >
            <Plus size={20} /><span>Nuevo Pedido</span>
          </motion.button>
        </div>
      </header>

      {/* HUD DE ANTICIPACIÓN Y PRODUCCIÓN NEO-BENTO */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4 shrink-0 w-full">
        {/* Entregas de Hoy */}
        <div className="bg-gradient-to-br from-red-50 to-white dark:from-red-900/10 dark:to-gray-900 lya:from-red-500/10 lya:to-lya-surface border border-red-100 dark:border-red-900/30 lya:border-red-500/20 p-5 rounded-[2rem] shadow-sm flex items-center justify-between transition-all md:hover:scale-[1.02] relative overflow-hidden">
          <div className="relative z-10">
            <p className="text-red-500 dark:text-red-400 font-black text-[10px] uppercase tracking-widest mb-1 flex items-center gap-1.5">
              <Flame size={14} /> Fuego / Hoy
            </p>
            <h3 className="text-3xl font-black text-red-600 dark:text-red-500">{hudMetrics.hoy}</h3>
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mt-1">Pedidos a entregar hoy</p>
          </div>
          <div className="bg-red-500 text-white p-3.5 rounded-2xl shadow-md shadow-red-500/20 relative z-10">
            <AlertTriangle size={24} />
          </div>
        </div>

        {/* Entregas de Mañana */}
        <div className="bg-gradient-to-br from-orange-50 to-white dark:from-orange-900/10 dark:to-gray-900 lya:from-orange-500/10 lya:to-lya-surface border border-orange-100 dark:border-orange-900/30 lya:border-orange-500/20 p-5 rounded-[2rem] shadow-sm flex items-center justify-between transition-all md:hover:scale-[1.02] relative overflow-hidden">
          <div className="relative z-10">
            <p className="text-orange-500 dark:text-orange-400 font-black text-[10px] uppercase tracking-widest mb-1 flex items-center gap-1.5">
              <Timer size={14} /> Mise en place
            </p>
            <h3 className="text-3xl font-black text-orange-600 dark:text-orange-500">{hudMetrics.manana}</h3>
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mt-1">Avanzar para mañana</p>
          </div>
          <div className="bg-orange-500 text-white p-3.5 rounded-2xl shadow-md shadow-orange-500/20 relative z-10">
            <CalendarClock size={24} />
          </div>
        </div>

        {/* Proximos 7 días */}
        <div className="bg-gradient-to-br from-purple-50 to-white dark:from-purple-900/10 dark:to-gray-900 lya:from-purple-500/10 lya:to-lya-surface border border-purple-100 dark:border-purple-900/30 lya:border-purple-500/20 p-5 rounded-[2rem] shadow-sm flex items-center justify-between transition-all md:hover:scale-[1.02] relative overflow-hidden">
          <div className="relative z-10">
            <p className="text-purple-500 dark:text-purple-400 font-black text-[10px] uppercase tracking-widest mb-1 flex items-center gap-1.5">
              <CalendarDays size={14} /> Radar
            </p>
            <h3 className="text-3xl font-black text-purple-600 dark:text-purple-500">{hudMetrics.proximos7}</h3>
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mt-1">Volumen prox. 7 días</p>
          </div>
          <div className="bg-purple-500 text-white p-3.5 rounded-2xl shadow-md shadow-purple-500/20 relative z-10">
            <ShoppingBasket size={24} />
          </div>
        </div>
      </div>

      {/* --- GRID DE TARJETAS KPI --- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-4 shrink-0 w-full">
        <KpiCard 
          title="Activos" value={conteos?.activos || 0} icon={ShoppingBasket} themeColor="blue" 
          isActive={activeTab === 'activos' && !showCancelados && !showEntregados && !searchQuery} 
          onClick={() => { 
            setActiveTab('activos'); 
            setSearchQuery(''); 
            setShowCancelados(false);
            setShowEntregados(false);
          }} 
        />
        <KpiCard 
          title="Atrasados" value={conteos?.atrasados || 0} icon={ClockAlert} themeColor="orange" 
          isActive={activeTab === 'atrasados' && !showCancelados && !showEntregados && !searchQuery} 
          onClick={() => { 
            setActiveTab('atrasados'); 
            setSearchQuery(''); 
            setShowCancelados(false);
            setShowEntregados(false);
          }} 
        />
        <KpiCard 
          title="Entregados Hoy" value={conteos?.entregadosHoy || 0} icon={PackageCheck} themeColor="emerald" 
          isActive={showEntregados} 
          onClick={() => { 
            setActiveTab('entregadosHoy'); 
            setOriginFilter('ALL');
            setSearchQuery(''); 
            setShowEntregados(true);
            setShowCancelados(false);
          }} 
        />
        <KpiCard 
          title="Cancelados Hoy" value={conteos?.canceladosHoy || 0} icon={Ban} themeColor="red" 
          isActive={showCancelados} 
          onClick={() => { 
            setActiveTab('canceladosHoy'); 
            setOriginFilter('ALL');
            setSearchQuery(''); 
            setShowCancelados(true);
            setShowEntregados(false);
          }} 
        />
      </div>

      {/* FILTRO RÁPIDO DE ORIGEN (Solo en Activos / Atrasados, con conteo estricto por pestaña) */}
      {(!showCancelados && !showEntregados) && (conteos.vitrinaActivos > 0 || tabOriginCounts.vitrina > 0 || originFilter !== 'ALL') && (
        <div className="flex items-center justify-between gap-2 mb-4 shrink-0">
          <div className="flex items-center gap-1.5 bg-white dark:bg-gray-900 lya:bg-lya-surface p-1 rounded-2xl border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 shadow-sm">
            {[
              { id: 'ALL', label: `Todos (${tabOriginCounts.total})` },
              { id: 'ENCARGO', label: `Encargos (${tabOriginCounts.encargos})` },
              { id: 'VITRINA', label: `Vitrina (${tabOriginCounts.vitrina})`, isVitrinaBtn: true },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOriginFilter(opt.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  originFilter === opt.id
                    ? opt.isVitrinaBtn
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'bg-emerald-500 lya:bg-lya-primary text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:text-gray-800'
                }`}
              >
                {opt.isVitrinaBtn && <Store size={13} />}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* GRID PRINCIPAL (Solo se muestra si los paneles están cerrados) */}
      {(!showCancelados && !showEntregados) && (
        <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 pb-20">
          {pedidosFiltrados.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }} 
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, ease: "easeOut" }} 
              className="flex flex-col items-center justify-center py-20 text-gray-400 dark:text-gray-600 lya:text-lya-text/50"
            >
              <ShoppingBasket size={64} className="mb-4 opacity-20" />
              <p className="text-xl font-bold">{searchQuery ? `No se encontró el pedido "${searchQuery}"` : 'No hay pedidos en esta sección'}</p>
            </motion.div>
          ) : (
            <motion.div
              key={`${activeTab}-${originFilter}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 content-start relative"
            >
              <AnimatePresence initial={false}>
                {pedidosFiltrados.map((pedido) => {
                  const finanzas = calcularFinanzas(pedido);
                  const isVitrina = pedido.tipoPedido === 'VITRINA';
                  const isActivo = pedido.estado !== 'entregado' && pedido.estado !== 'cancelado';
                  const canWhatsapp = isActivo && hasValidWhatsappPhone(pedido);
                  const fechaRaw = new Date(pedido.fechaEntrega);
                  const fecha = fechaRaw.toLocaleDateString('es-MX', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' });
                  
                  const isAtrasado = fechaRaw < new Date() && pedido.estado !== 'entregado' && pedido.estado !== 'cancelado';
                  
                  const isHoy = fechaRaw >= hudMetrics.today && fechaRaw < hudMetrics.tomorrow && !isAtrasado && pedido.estado !== 'entregado' && pedido.estado !== 'cancelado';
                  const isManana = fechaRaw >= hudMetrics.tomorrow && fechaRaw < hudMetrics.dayAfterTomorrow && !isAtrasado && pedido.estado !== 'entregado' && pedido.estado !== 'cancelado';

                  const catText = Array.isArray(pedido.categoria)
                    ? pedido.categoria.join(' / ')
                    : (pedido.categoria || 'Pastel');

                  const whatsappTitle = !pedido.comprobanteEnviado
                    ? 'Enviar comprobante inicial por WhatsApp'
                    : finanzas.deuda > 0
                      ? 'Recordar entrega y saldo por WhatsApp'
                      : 'Enviar recordatorio de entrega por WhatsApp';

                  return (
                    <motion.div
                      key={pedido.id} 
                      layout="position" 
                      initial={{ opacity: 0, y: 10 }} 
                      animate={{ opacity: 1, y: 0 }} 
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{
                        duration: 0.2,
                        ease: "easeOut",
                        layout: { duration: 0.22, ease: "easeOut" }
                      }} 
                      onClick={() => abrirDetalles(pedido)} 
                      className={`cursor-pointer relative overflow-hidden rounded-[2rem] border p-5 shadow-sm transition-[background-color,border-color,box-shadow] duration-200 flex flex-col justify-between h-full bg-white dark:bg-gray-900 lya:bg-lya-surface transform-gpu antialiased
                        ${isVitrina ? 'border-amber-300/80 dark:border-amber-700/60' : finanzas.requiereLiquidacionUrgente ? 'border-rose-500/50 shadow-rose-500/10 lya:border-rose-500/50' : 'border-gray-100 dark:border-gray-800 md:hover:border-emerald-400/50 lya:border-lya-border/30 lya:md:hover:border-lya-secondary/50'}
                        ${isAtrasado ? 'border-orange-500/50 shadow-orange-500/10' : ''}`}
                    >
                      {/* ETIQUETAS DE PRODUCCIÓN (BADGES) */}
                      {isVitrina ? (
                        <div className="absolute top-0 right-0 bg-amber-500 text-white text-[10px] font-black px-3 py-1 rounded-bl-xl shadow-sm z-10 flex items-center gap-1">
                          <Store size={11} /> VITRINA
                        </div>
                      ) : (
                        <>
                          {isAtrasado && <div className="absolute top-0 right-0 bg-rose-500 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl shadow-sm z-10">ATRASADO</div>}
                          {isHoy && <div className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl shadow-sm z-10 animate-pulse flex items-center gap-1"><Flame size={12}/> ¡ENTREGAR HOY!</div>}
                          {isManana && <div className="absolute top-0 right-0 bg-orange-500 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl shadow-sm z-10 flex items-center gap-1"><Timer size={12}/> AVANZAR HOY</div>}
                        </>
                      )}

                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex-1 min-w-0 pr-4">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 lya:text-lya-text/60 uppercase tracking-wider mb-2 inline-block lya:border lya:border-lya-border/30">{pedido.id}</span>
                            <h3 className="text-lg font-bold truncate text-gray-800 dark:text-white lya:text-lya-text">{pedido.cliente}</h3>
                          </div>
                          <div className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border ${isAtrasado || isHoy ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' : isManana ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20' : 'bg-emerald-50 dark:bg-emerald-500/10 lya:bg-lya-secondary/10 text-emerald-600 dark:text-emerald-400 lya:text-lya-secondary border-emerald-500/10 lya:border-lya-secondary/20'}`}>
                            <CalendarClock size={14} /> {fecha}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 mb-4 mt-2">
                          <span className="text-[10px] font-extrabold bg-indigo-50 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800/50 lya:border-indigo-800/50 px-2 py-1 rounded-md shadow-sm">
                            {catText}
                          </span>
                          {pedido.porciones?.map((p, idx) => <span key={idx} className="text-[10px] font-bold bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400 lya:bg-lya-bg lya:text-lya-text px-2 py-1 rounded-md border border-amber-100 dark:border-amber-900/30 lya:border-lya-border/40">{p}</span>)}
                          {pedido.saborPan?.map((s, idx) => <span key={idx} className="text-[10px] font-bold bg-purple-50 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400 lya:bg-lya-bg lya:text-lya-text px-2 py-1 rounded-md border border-purple-100 dark:border-purple-900/30 lya:border-lya-border/40">{s}</span>)}
                        </div>
                        
                        <p className="text-sm text-gray-600 dark:text-gray-400 lya:text-lya-text/70 mb-6 line-clamp-2 min-h-[40px] italic">
                          {pedido.descripcion ? `"${pedido.descripcion}"` : (isVitrina ? 'Producción libre lista para venta en mostrador' : '')}
                        </p>
                      </div>

                      <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg/50 rounded-2xl p-4 border border-gray-100 dark:border-gray-700/50 lya:border-lya-border/30">
                        <div className="flex justify-between text-xs font-bold mb-2 uppercase tracking-widest text-gray-400 lya:text-lya-text/50">
                          <span>Total</span>
                          <span className="text-gray-800 dark:text-white lya:text-lya-text">${(parseFloat(pedido.costoTotal) || 0).toFixed(2)}</span>
                        </div>
                        
                        <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 lya:bg-lya-border/40 rounded-full overflow-hidden mb-4">
                          <motion.div
                            initial={false}
                            animate={{ width: `${pedido.costoTotal > 0 ? Math.min((finanzas.totalPagado / pedido.costoTotal) * 100, 100) : 100}%` }}
                            className={`h-full ${finanzas.estaLiquidado ? 'bg-emerald-500 lya:bg-lya-secondary' : 'bg-amber-400 lya:bg-lya-primary'}`}
                          />
                        </div>

                        <div className="flex justify-between items-center gap-2">
                          {finanzas.estaLiquidado ? (
                            <div className="text-xs font-bold flex items-center gap-1 text-emerald-600 dark:text-emerald-400 lya:text-lya-secondary">
                              <CheckCircle2 size={14} /> Liquidado
                            </div>
                          ) : (
                            <div className={`text-xs font-bold ${finanzas.requiereLiquidacionUrgente ? 'text-red-500 animate-pulse' : 'text-amber-600 lya:text-lya-text'}`}>
                              Resta: ${finanzas.deuda.toFixed(2)}
                            </div>
                          )}
                          
                          <div className="flex items-center gap-1.5">
                            {canWhatsapp && (
                              <motion.button
                                whileTap={{ scale: 0.95 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickWhatsappReminder(pedido, finanzas);
                                }}
                                title={whatsappTitle}
                                className="relative p-2 text-[#25D366] hover:bg-[#25D366]/15 dark:hover:bg-[#25D366]/20 rounded-lg transition-colors"
                              >
                                <MessageCircle size={18} />
                                {!pedido.comprobanteEnviado && (
                                  <span
                                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white dark:ring-gray-900"
                                    aria-hidden="true"
                                  />
                                )}
                              </motion.button>
                            )}

                            <motion.button whileTap={{ scale: 0.95 }} onClick={(e) => { e.stopPropagation(); abrirTicket(pedido); }} title="Ver Ticket" className="p-2 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 lya:text-lya-secondary lya:hover:bg-lya-secondary/10 rounded-lg transition-colors">
                              <FileText size={18} />
                            </motion.button>
                            
                            <motion.button whileTap={{ scale: 0.95 }} onClick={(e) => { e.stopPropagation(); pedirConfirmacion(pedido, 'cancelar'); }} title="Cancelar Pedido" className="p-2 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 lya:text-red-500 lya:hover:bg-red-500/10 rounded-lg transition-colors">
                              <Ban size={18} />
                            </motion.button>

                            <motion.button 
                              whileTap={{ scale: 0.95 }}
                              onClick={(e) => { e.stopPropagation(); pedirConfirmacion(pedido, 'entregar'); }} 
                              disabled={!finanzas.estaLiquidado}
                              title={finanzas.estaLiquidado ? "Marcar como Entregado" : "Debes registrar el pago total antes de entregar"}
                              className={`p-2 rounded-lg transition-colors ${finanzas.estaLiquidado ? 'text-emerald-500 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-900/30 lya:text-lya-primary lya:hover:bg-lya-primary/10' : 'text-gray-300 dark:text-gray-600 lya:text-lya-text/30 cursor-not-allowed'}`}
                            >
                              <PackageCheck size={18} />
                            </motion.button>

                            {!finanzas.estaLiquidado && (
                              <motion.button whileTap={{ scale: 0.95 }} onClick={(e) => { e.stopPropagation(); abrirModalAbono(pedido); }} className="bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-secondary lya:hover:bg-lya-secondary/90 text-white lya:text-lya-surface px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm">
                                <DollarSign size={14} className="inline mr-1" /> Abonar
                              </motion.button>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </motion.div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* PANEL LATERAL DESLIZANTE CON DESGLOSE CONTABLE CLARO                      */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {(showCancelados || showEntregados) && (
          <div className="fixed inset-0 z-[9990] flex justify-end overflow-hidden">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} 
              transition={{ duration: 0.2, ease: "easeOut" }} 
              onClick={() => { setShowCancelados(false); setShowEntregados(false); setActiveTab('activos'); setOriginFilter('ALL'); }} 
              className="absolute inset-0 bg-black/60 backdrop-blur-sm z-0" 
            />
            <motion.div 
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} 
              transition={{ type: 'spring', damping: 25, stiffness: 200 }} 
              className="relative z-10 w-full max-w-md h-[100dvh] bg-white dark:bg-gray-900 lya:bg-lya-surface shadow-2xl flex flex-col"
            >
              {/* ENCABEZADO DEL PANEL */}
              <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/40 shrink-0">
                <div className={`flex items-center gap-3 ${showCancelados ? 'text-red-500' : 'text-emerald-500 lya:text-lya-primary'}`}>
                  <div className={`p-2 rounded-xl ${showCancelados ? 'bg-red-100 dark:bg-red-900/30' : 'bg-emerald-100 dark:bg-emerald-900/30 lya:bg-lya-primary/20'}`}>
                    {showCancelados ? <Trash2 size={24} /> : <CheckCircle2 size={24} />}
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text leading-tight">
                      {showCancelados ? 'Papelera Hoy' : 'Entregados Hoy'}
                    </h2>
                    <p className="text-xs font-medium text-gray-400">
                      {showCancelados
                        ? 'Auditoría de pedidos y anticipos anulados'
                        : 'Resumen de pedidos entregados hoy'}
                    </p>
                  </div>
                </div>
                <motion.button 
                  whileTap={{ scale: 0.95 }}
                  onClick={() => { setShowCancelados(false); setShowEntregados(false); setActiveTab('activos'); setOriginFilter('ALL'); }} 
                  className="p-2 bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                >
                  <X size={20} className="text-gray-500" />
                </motion.button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar pb-10">
                {pedidosFiltrados.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-3 p-3.5 bg-gray-50 dark:bg-gray-800/60 lya:bg-lya-bg border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/40 rounded-2xl">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2 rounded-xl shrink-0 ${showCancelados ? 'bg-red-500/10 text-red-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                          {showCancelados ? <PackageX size={18} /> : <PackageCheck size={18} />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 truncate">
                            {showCancelados ? 'Anulados' : 'Entregados'}
                          </p>
                          <p className="text-base font-black text-gray-900 dark:text-white lya:text-lya-text">
                            {panelSummaryMetrics.totalPedidos} {panelSummaryMetrics.totalPedidos === 1 ? 'pedido' : 'pedidos'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 border-l border-gray-200 dark:border-gray-700 pl-3">
                        <div className={`p-2 rounded-xl shrink-0 ${showCancelados ? 'bg-amber-500/10 text-amber-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                          <Receipt size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 truncate">
                            Valor Pedidos
                          </p>
                          <p className={`text-base font-black ${showCancelados ? 'text-gray-500 line-through' : 'text-gray-900 dark:text-white lya:text-lya-text'}`}>
                            ${panelSummaryMetrics.valorPedidos.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {showCancelados ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/40">
                          <div className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
                            <Wallet size={13} />
                            <span className="text-[10px] font-black uppercase tracking-wider">
                              En Caja Anulado
                            </span>
                          </div>
                          <span className="text-xs font-black text-red-600 dark:text-red-400">
                            -${panelSummaryMetrics.cajaAfectadaCancelados.toFixed(2)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-100/80 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/60">
                          <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                            No Cobrado
                          </span>
                          <span className="text-xs font-black text-gray-600 dark:text-gray-300">
                            ${panelSummaryMetrics.sinCobrarCancelados.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/40">
                          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                            <Banknote size={13} />
                            <span className="text-[10px] font-black uppercase tracking-wider">
                              Cobrado Hoy
                            </span>
                          </div>
                          <span className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                            +${panelSummaryMetrics.cobradoHoyEntregados.toFixed(2)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/40">
                          <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                            <CalendarCheck size={13} />
                            <span className="text-[10px] font-black uppercase tracking-wider">
                              Abonado Antes
                            </span>
                          </div>
                          <span className="text-xs font-black text-blue-700 dark:text-blue-300">
                            ${panelSummaryMetrics.abonadoAntesEntregados.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {pedidosFiltrados.length === 0 ? (
                  <div className="text-center text-gray-400 mt-10">
                    {showCancelados ? <CheckCircle2 size={40} className="mx-auto mb-3 opacity-30" /> : <PackageCheck size={40} className="mx-auto mb-3 opacity-30" />}
                    <p className="font-bold">{showCancelados ? 'Día limpio' : 'Aún no hay entregas'}</p>
                    <p className="text-xs">{showCancelados ? 'No hay pedidos cancelados el día de hoy.' : 'Los pedidos entregados aparecerán aquí.'}</p>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-black uppercase text-gray-400 tracking-widest">
                        {showCancelados
                          ? `Pedidos Anulados (${pedidosFiltrados.length})`
                          : `Pedidos Entregados (${pedidosFiltrados.length})`}
                      </h3>
                    </div>

                    <div className="space-y-3">
                      {pedidosFiltrados.map(pedido => {
                        const hoyStr = new Date().toDateString();
                        const fechaActualizacion = new Date(pedido.updatedAt || pedido.fechaEntrega).toLocaleTimeString('es-MX', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true
                        });
                        const costoNum = parseFloat(pedido.costoTotal) || 0;
                        const abonosList = Array.isArray(pedido.abonos) ? pedido.abonos : [];
                        const totalPagado = abonosList.reduce((sum, ab) => sum + (parseFloat(ab.monto) || 0), 0);
                        const pagadoHoyPedido = abonosList
                          .filter(ab => ab.fecha && new Date(ab.fecha).toDateString() === hoyStr)
                          .reduce((sum, ab) => sum + (parseFloat(ab.monto) || 0), 0);
                        const pagadoAntesPedido = Math.max(0, totalPagado - pagadoHoyPedido);

                        const porcionesList = Array.isArray(pedido.porciones)
                          ? pedido.porciones
                          : (pedido.porciones ? [pedido.porciones] : []);
                        const saboresList = Array.isArray(pedido.saborPan)
                          ? pedido.saborPan
                          : (pedido.saborPan ? [pedido.saborPan] : []);
                        const catText = Array.isArray(pedido.categoria)
                          ? pedido.categoria.join(' / ')
                          : (pedido.categoria || 'Pastel Personalizado');

                        if (showCancelados) {
                          const motivoMostrar = pedido.motivoCancelacion || pedido.cancelReason || pedido.motivo || 'Cancelado desde POS';

                          return (
                            <div
                              key={pedido.id}
                              onClick={() => abrirDetalles(pedido)}
                              className="cursor-pointer p-4 border border-red-200/80 dark:border-red-900/40 bg-red-50/70 dark:bg-red-950/20 rounded-2xl transition-all hover:shadow-md"
                            >
                              <div className="flex justify-between items-start mb-2">
                                <span className="font-black text-gray-900 dark:text-white lya:text-lya-text text-base">
                                  {pedido.id}
                                </span>
                                <div className="flex items-center gap-2">
                                  {costoNum > 0 && (
                                    <span className="text-xs font-black text-gray-400 line-through">
                                      ${costoNum.toFixed(2)}
                                    </span>
                                  )}
                                  <span className="text-[10px] font-black text-red-500 bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded uppercase">
                                    Pedido Anulado
                                  </span>
                                </div>
                              </div>

                              <div className="mb-3">
                                <div className="inline-flex flex-col bg-white dark:bg-gray-800 lya:bg-lya-bg border border-red-200 dark:border-red-900/50 text-red-500 dark:text-red-400 px-2.5 py-1.5 rounded-lg shadow-sm">
                                  <span className="text-[10px] font-black uppercase tracking-widest leading-none">
                                    Cliente: {pedido.cliente || 'Público General'}
                                    {pedido.telefono ? ` | Cel: ${pedido.telefono}` : ''}
                                  </span>
                                  <span className="text-[9px] font-bold mt-1.5 pt-1 border-t border-red-100 dark:border-red-900/50 opacity-90 leading-none uppercase">
                                    Entrega: {pedido.tipoEntrega || 'Sucursal'}
                                  </span>
                                </div>
                              </div>

                              <div className="mb-3 bg-white/90 dark:bg-gray-900/60 lya:bg-lya-bg rounded-xl p-2.5 border border-red-100 dark:border-red-900/30 space-y-1.5">
                                <p className="text-[9px] font-black uppercase tracking-wider text-gray-400 mb-1">
                                  Detalle del pedido anulado
                                </p>
                                <div className="flex items-center justify-between text-xs py-1 border-b border-gray-100 dark:border-gray-800">
                                  <div className="flex items-center gap-1.5 pr-2">
                                    <span className="font-black text-red-500">1x</span>
                                    <span className="font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text">
                                      {catText}
                                    </span>
                                  </div>
                                  <span className="font-bold text-gray-400 line-through shrink-0">
                                    ${costoNum.toFixed(2)}
                                  </span>
                                </div>

                                {(porcionesList.length > 0 || saboresList.length > 0) && (
                                  <div className="flex flex-wrap gap-1 pt-1">
                                    {porcionesList.map((p, idx) => (
                                      <span key={idx} className="text-[9px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded border border-amber-100 dark:border-amber-900/30">
                                        {p}
                                      </span>
                                    ))}
                                    {saboresList.map((s, idx) => (
                                      <span key={idx} className="text-[9px] font-bold bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded border border-purple-100 dark:border-purple-900/30">
                                        {s}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {pedido.descripcion && (
                                  <p className="text-[11px] text-gray-500 dark:text-gray-400 italic line-clamp-2 pt-0.5">
                                    "{pedido.descripcion}"
                                  </p>
                                )}

                                <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-gray-100 dark:border-gray-800 font-bold">
                                  <span className="text-red-500">Anticipo anulado en caja:</span>
                                  <span className={totalPagado > 0 ? 'text-red-500 line-through' : 'text-gray-400'}>
                                    ${Math.max(0, totalPagado).toFixed(2)}
                                  </span>
                                </div>
                              </div>

                              <p className="text-[11px] text-gray-500 leading-snug">
                                Motivo: {motivoMostrar}
                              </p>
                              <div className="flex items-center justify-between gap-2 mt-2.5">
                                <span className="bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] font-bold px-2 py-1 rounded-lg uppercase tracking-wider">
                                  🕒 {fechaActualizacion}
                                </span>
                                <motion.button
                                  whileTap={{ scale: 0.95 }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    abrirTicket(pedido);
                                  }}
                                  className="text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-widest bg-white dark:bg-gray-800 border border-red-200 dark:border-red-900/40 hover:bg-red-50 text-red-500 transition-colors flex items-center gap-1 shadow-sm"
                                >
                                  <FileText size={12} /> Ticket
                                </motion.button>
                              </div>
                            </div>
                          );
                        } else {
                          return (
                            <div
                              key={pedido.id}
                              onClick={() => abrirDetalles(pedido)}
                              className="cursor-pointer p-4 border border-green-200/80 dark:border-green-900/40 bg-green-50/50 dark:bg-green-950/20 rounded-2xl transition-all hover:shadow-md"
                            >
                              <div className="flex justify-between items-start mb-2">
                                <span className="font-black text-gray-900 dark:text-white lya:text-lya-text text-base">
                                  {pedido.id}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-black text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded uppercase">
                                    Entregado
                                  </span>
                                </div>
                              </div>

                              <div className="mb-3">
                                <div className="inline-flex flex-col bg-white dark:bg-gray-800 border border-green-200 dark:border-green-900/50 text-emerald-600 dark:text-emerald-400 px-2.5 py-1.5 rounded-lg shadow-sm">
                                  <span className="text-[10px] font-black uppercase tracking-widest leading-none">
                                    Cliente: {pedido.cliente || 'Público General'}
                                    {pedido.telefono ? ` | Cel: ${pedido.telefono}` : ''}
                                  </span>
                                </div>
                              </div>

                              <div className="mb-3 bg-white/90 dark:bg-gray-900/60 lya:bg-lya-bg rounded-xl p-2.5 border border-green-100 dark:border-green-900/30 space-y-1.5">
                                <div className="flex items-center justify-between text-xs py-0.5">
                                  <div className="flex items-center gap-1.5 pr-2">
                                    <span className="font-black text-emerald-600">1x</span>
                                    <span className="font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text">
                                      {catText}
                                    </span>
                                  </div>
                                  <span className="font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                                    ${costoNum.toFixed(2)}
                                  </span>
                                </div>
                                {(porcionesList.length > 0 || saboresList.length > 0) && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {porcionesList.map((p, idx) => (
                                      <span key={idx} className="text-[9px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded">
                                        {p}
                                      </span>
                                    ))}
                                    {saboresList.map((s, idx) => (
                                      <span key={idx} className="text-[9px] font-bold bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded">
                                        {s}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-gray-100 dark:border-gray-800 font-bold text-gray-500 dark:text-gray-400">
                                  <span>Cobrado hoy: <b className="text-emerald-600 dark:text-emerald-400">+${pagadoHoyPedido.toFixed(2)}</b></span>
                                  {pagadoAntesPedido > 0 && (
                                    <span>Abonado antes: <b className="text-blue-600 dark:text-blue-400">${pagadoAntesPedido.toFixed(2)}</b></span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between mt-3">
                                <span className="bg-green-100 dark:bg-green-900/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold px-2 py-1 rounded-lg uppercase tracking-wider">
                                  🕒 {fechaActualizacion}
                                </span>
                                <motion.button
                                  whileTap={{ scale: 0.95 }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    abrirTicket(pedido);
                                  }}
                                  className="text-[10px] font-black px-2.5 py-1.5 rounded-lg uppercase tracking-widest bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 text-gray-600 dark:text-gray-300 transition-colors flex items-center gap-1.5 shadow-sm"
                                >
                                  <FileText size={14} /> Ticket
                                </motion.button>
                              </div>
                            </div>
                          );
                        }
                      })}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- CÁPSULA NEO-BENTO DE ÉXITO --- */}
      <AnimatePresence>
        {successScreen?.isOpen && (
          <div className="fixed top-8 left-0 right-0 z-[9999] flex justify-center pointer-events-none px-4">
            <motion.div 
              initial={{ opacity: 0, y: -50, scale: 0.9 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="bg-white dark:bg-gray-900 lya:bg-lya-surface text-gray-800 dark:text-white lya:text-lya-text px-6 py-4 rounded-full shadow-2xl flex items-center gap-3 font-bold border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 pointer-events-auto"
            >
              <div className="bg-emerald-100 dark:bg-emerald-500/20 lya:bg-lya-primary/20 p-1.5 rounded-full shrink-0">
                <CheckCircle2 size={20} className="text-emerald-500 lya:text-lya-primary" />
              </div>
              <div className="flex flex-col">
                  <span className="text-sm text-center">{successScreen.title || 'Acción exitosa'}</span>
                  {successScreen.subtitle && <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 leading-none mt-0.5 text-center">{successScreen.subtitle}</span>}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
                <div className={`p-4 rounded-full mb-4 ${detallesModal.bgIcon}`}>
                  {detallesModal.icon}
                </div>
                <h3 className="text-xl font-bold text-gray-800 dark:text-white lya:text-lya-text mb-2">{detallesModal.title}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 lya:text-lya-text/60">{detallesModal.description}</p>
                
                {detallesModal.requireInput && (
                  <div className="w-full mt-4 mb-2">
                    <input 
                      type={detallesModal.inputType || 'text'} 
                      value={modalInputValue} 
                      onChange={(e) => setModalInputValue(e.target.value)} 
                      placeholder={detallesModal.inputPlaceholder}
                      className="w-full bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-800 dark:text-gray-200 lya:text-lya-text text-sm rounded-xl py-3 px-4 outline-none focus:ring-2 focus:ring-red-500/50 transition-all border border-gray-200 dark:border-gray-700 lya:border-lya-border/50 text-center font-medium shadow-inner"
                    />
                  </div>
                )}

                {new Date() < new Date(confirmModal.pedido?.fechaEntrega) && confirmModal.tipo === 'entregar' && (
                  <div className="mt-4 flex items-start gap-2 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-500 p-3 rounded-xl text-left border border-amber-200 dark:border-amber-500/30">
                    <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                    <span className="text-xs font-medium">Nota: Este pedido estaba programado para el {new Date(confirmModal.pedido?.fechaEntrega).toLocaleDateString('es-MX', { weekday: 'short', month: 'short', day: 'numeric'})}.</span>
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
                    if (detallesModal.requireInput) {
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
                  className={`flex-1 text-white lya:text-lya-surface font-bold py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 ${isSubmitting ? 'opacity-50 cursor-not-allowed' : 'md:hover:-translate-y-0.5'} ${detallesModal.color}`}
                >
                  {isSubmitting ? <><Loader2 className="animate-spin" size={18} /><span>Procesando</span></> : 'Confirmar'}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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

      <NuevoPedidoModal 
        isOpen={isModalOpen} 
        onClose={cerrarModalNuevoPedido} 
        onSave={guardarPedido} 
        fechaPredefinida={fechaPredefinida} 
        pedidoAEditar={pedidoAEditar}
        isSubmitting={isSubmitting}
      />

      <RefundConfirmModal 
        isOpen={refundConfirmModal.isOpen}
        devolucion={refundConfirmModal.devolucion}
        onClose={() => setRefundConfirmModal({ isOpen: false, datosPedido: null, devolucion: 0 })}
        onConfirm={confirmarReembolso}
        isSubmitting={isSubmitting}
      />

      {/* MODAL DE ETIQUETAS EN HOJA CARTA Y LOTES DE VITRINA */}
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

                  <form id="abonoForm" onSubmit={submitPago} className="space-y-6">
                    
                    <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 rounded-2xl p-5 space-y-4">
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <label className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 uppercase">Monto a Abonar</label>
                          <motion.button whileTap={{ scale: 0.95 }} type="button" onClick={() => setAbonoForm({...abonoForm, monto: fin.deuda.toString()})} className="text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 lya:bg-lya-secondary/20 lya:text-lya-secondary px-2 py-1 rounded-md transition-colors hover:bg-emerald-200">Liquidar Restante</motion.button>
                        </div>
                        <div className="relative">
                          <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                          <input type="number" required min="1" max={fin.deuda} step="0.01" placeholder="0.00" value={abonoForm.monto} onChange={(e) => setAbonoForm({...abonoForm, monto: e.target.value})} className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/50 rounded-xl pl-12 pr-4 py-3 text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-secondary/30 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 block ml-1">Selecciona Método</label>
                      <div className="grid grid-cols-2 gap-3">
                        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => setAbonoForm({...abonoForm, metodo: 'efectivo'})}
                          className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-colors ${abonoForm.metodo === 'efectivo' ? 'border-emerald-500 bg-emerald-500/10 lya:border-lya-primary lya:bg-lya-primary/10 shadow-sm' : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/40 bg-white dark:bg-gray-800 lya:bg-lya-surface hover:border-gray-300'}`}>
                          <Banknote size={24} className={`mb-1.5 ${abonoForm.metodo === 'efectivo' ? 'text-emerald-500 lya:text-lya-primary' : 'text-gray-400'}`} />
                          <span className={`text-[11px] font-bold ${abonoForm.metodo === 'efectivo' ? 'text-gray-900 dark:text-white' : 'text-gray-400'}`}>Efectivo</span>
                        </motion.button>
                        
                        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => setAbonoForm({...abonoForm, metodo: 'transferencia'})}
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
                                <input type="number" min={abonoForm.monto || 0} step="0.01" placeholder="Ej: 500" value={abonoForm.recibido} onChange={(e) => setAbonoForm({...abonoForm, recibido: e.target.value})} className="w-full bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/50 rounded-xl pl-12 pr-4 py-3 text-lg font-bold text-gray-800 dark:text-white lya:text-lya-text outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-secondary/30 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                              </div>
                              
                              <div className="flex gap-2 mt-3 overflow-x-auto custom-scrollbar pb-1">
                                <motion.button whileTap={{ scale: 0.95 }} type="button" onClick={() => setAbonoForm({...abonoForm, recibido: (parseFloat(abonoForm.monto) || 0).toString()})} className="px-4 py-2 bg-emerald-500/10 lya:bg-lya-secondary/10 text-emerald-600 lya:text-lya-secondary border border-emerald-500/20 lya:border-lya-secondary/20 rounded-lg text-xs font-black whitespace-nowrap active:scale-95 transition-transform">
                                  Exacto
                                </motion.button>
                                {[50, 100, 200, 500, 1000].filter(v => v > (parseFloat(abonoForm.monto) || 0)).map(val => (
                                  <motion.button whileTap={{ scale: 0.95 }} type="button" key={val} onClick={() => setAbonoForm({...abonoForm, recibido: val.toString()})} className="px-4 py-2 bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-700 dark:text-gray-300 lya:text-lya-text border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 rounded-lg text-xs font-bold whitespace-nowrap hover:bg-gray-100 dark:hover:bg-gray-700 shadow-sm active:scale-95 transition-transform">
                                    ${val}
                                  </motion.button>
                                ))}
                              </div>
                            </div>

                            <AnimatePresence>
                              {mostrarCambio && (
                                <motion.div 
                                  initial={{ opacity: 0, scale: 0.9, height: 0 }} 
                                  animate={{ opacity: 1, scale: 1, height: 'auto' }} 
                                  exit={{ opacity: 0, scale: 0.9, height: 0 }} 
                                  className="overflow-hidden mt-3"
                                >
                                  <div className="flex justify-between items-center p-4 bg-emerald-50 dark:bg-emerald-900/20 lya:bg-lya-primary/10 rounded-[1.5rem] border border-emerald-200 dark:border-emerald-800/50 lya:border-lya-primary/30">
                                    <div className="flex items-center gap-2.5">
                                      <div className="bg-emerald-100 dark:bg-emerald-900/50 lya:bg-lya-primary/20 p-2 rounded-xl">
                                        <Calculator size={20} className="text-emerald-600 dark:text-emerald-400 lya:text-lya-primary"/>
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
                              {transferInfo.bank_accounts.map(acc => (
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
                  <motion.button whileTap={{ scale: 0.95 }} type="submit" form="abonoForm" disabled={isAbonoSubmitDisabled} className={`w-full bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-secondary lya:hover:bg-lya-secondary/90 text-white lya:text-lya-surface font-bold py-4 rounded-xl shadow-lg shadow-emerald-500/30 lya:shadow-lya-secondary/30 transition-all flex items-center justify-center gap-2 ${isAbonoSubmitDisabled ? 'opacity-70 cursor-not-allowed' : 'md:hover:-translate-y-0.5'}`}>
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
    </motion.div>
  );
}