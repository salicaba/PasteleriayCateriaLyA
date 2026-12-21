// src/modules/pasteleria/views/DetallePedidoModal.jsx
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X, Calendar, Clock, User, Phone, MapPin, Edit3, Layers, DollarSign,
  CameraOff, ShoppingBasket, Camera, Smartphone, Landmark, MessageCircle,
  Image as ImageIcon, Loader2, PackageCheck, Banknote, Wallet, Calculator,
  CheckCircle2, Ban, ScanBarcode, FileText, Store, Bell, Send
} from 'lucide-react';
import client from '../../../api/client';
import {
  extractValidMexicoPhone,
  resolvePasteleriaWhatsappMode,
  buildPasteleriaWhatsappMessage,
  openPasteleriaWhatsapp,
} from '../utils/pasteleriaWhatsapp';

export default function DetallePedidoModal({
  isOpen,
  onClose,
  pedido,
  onEdit,
  onAbonar,
  onEntregar,
  onCancelar,
  onCobrarYEntregar,
  onOpenTicket,
  onOpenLabels,
  onWhatsappSent,
  calcularFinanzas,
  isSubmitting = false,
}) {
  const [transferInfo, setTransferInfo] = useState(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [isLoadingEdit, setIsLoadingEdit] = useState(false);

  // 🔥 Flujo Express: Cobrar Restante y Entregar directo desde Detalle
  const [showExpressCheckout, setShowExpressCheckout] = useState(false);
  const [expressMetodo, setExpressMetodo] = useState('efectivo');
  const [expressRecibido, setExpressRecibido] = useState('');
  const [expressCliente, setExpressCliente] = useState('');
  const [expressTelefono, setExpressTelefono] = useState('');

  // Candados asíncronos anti doble-clic
  const lockRef = useRef(false);
  const whatsappLockRef = useRef(false);

  useEffect(() => {
    if (isOpen && pedido) {
      client.get('/settings')
        .then((res) => { if (res.data) setTransferInfo(res.data); })
        .catch((err) => console.error('Error al cargar datos bancarios:', err));

      setActivePhotoIdx(0);
      setIsLoadingEdit(false);
      setShowExpressCheckout(false);
      setExpressMetodo('efectivo');
      setExpressRecibido('');
      setExpressCliente(pedido.cliente || '');
      setExpressTelefono(pedido.telefono || '');
      lockRef.current = false;
      whatsappLockRef.current = false;
    }
  }, [isOpen, pedido?.id]);

  // Si se liquida vía modal de Abono mientras Detalle está abierto, cerramos el panel express
  const finanzas = pedido ? calcularFinanzas(pedido) : { totalPagado: 0, deuda: 0, estaLiquidado: false };

  useEffect(() => {
    if (finanzas.estaLiquidado && showExpressCheckout) {
      setShowExpressCheckout(false);
    }
  }, [finanzas.estaLiquidado, showExpressCheckout]);

  const handleEditClick = async () => {
    if (lockRef.current || isSubmitting) return;
    lockRef.current = true;
    setIsLoadingEdit(true);

    await new Promise((resolve) => setTimeout(resolve, 120));

    try {
      await Promise.resolve(onEdit(pedido));
      onClose();
    } catch (error) {
      console.error('Error al preparar la edición:', error);
    } finally {
      lockRef.current = false;
      setIsLoadingEdit(false);
    }
  };

  const handleConfirmExpressCheckout = async (e) => {
    e.preventDefault();
    if (lockRef.current || isSubmitting || !onCobrarYEntregar) return;

    const deudaActual = Math.max(0, Number(finanzas.deuda) || 0);
    const recibidoNum = parseFloat(expressRecibido);
    if (expressMetodo === 'efectivo' && expressRecibido !== '' && (isNaN(recibidoNum) || recibidoNum < deudaActual)) {
      return;
    }

    lockRef.current = true;
    try {
      const payload = { metodo: expressMetodo };
      const nombreLimpio = expressCliente.trim();
      const telLimpio = expressTelefono.trim();
      if (nombreLimpio && nombreLimpio !== pedido.cliente) {
        payload.cliente = nombreLimpio;
      }
      if (telLimpio !== (pedido.telefono || '')) {
        payload.telefono = telLimpio;
      }

      await onCobrarYEntregar(pedido.id, payload);
    } finally {
      setTimeout(() => {
        lockRef.current = false;
      }, 600);
    }
  };

  const handleWhatsappFollowUp = (intent) => {
    if (!pedido || whatsappLockRef.current) return;
    const validPhone = extractValidMexicoPhone(pedido.telefono);
    if (!validPhone) {
      toast.error('Este pedido no tiene un número de WhatsApp válido (10 dígitos).');
      return;
    }

    whatsappLockRef.current = true;
    const resolvedMode = resolvePasteleriaWhatsappMode(pedido, intent);
    const message = buildPasteleriaWhatsappMessage({
      pedido,
      finanzas,
      transferInfo,
      intent,
    });

    if (!pedido.comprobanteEnviado) {
      onWhatsappSent?.(pedido.id);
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

    if (resolvedMode === 'ready') {
      toast.success('Abriendo WhatsApp para avisar que el pedido está listo...');
    } else if (resolvedMode === 'initial') {
      toast.success('Abriendo WhatsApp con el comprobante inicial...');
    } else {
      toast.success('Abriendo WhatsApp con recordatorio del pedido...');
    }
  };

  if (!pedido) return null;

  const isVitrina = pedido.tipoPedido === 'VITRINA';
  const isActivo = pedido.estado !== 'entregado' && pedido.estado !== 'cancelado';
  const validWhatsappPhone = extractValidMexicoPhone(pedido.telefono);
  const comprobanteYaEnviado = Boolean(pedido.comprobanteEnviado);
  const isImageLoading = pedido.imagenesReferencia === undefined;
  const tieneImagenes = Array.isArray(pedido.imagenesReferencia) && pedido.imagenesReferencia.length > 0;

  const categoriasList = Array.isArray(pedido.categoria)
    ? pedido.categoria
    : pedido.categoria
      ? [pedido.categoria]
      : ['Pastel'];

  const deudaSegura = Math.max(0, Number(finanzas.deuda) || 0);
  const recibidoNum = parseFloat(expressRecibido) || 0;
  const mostrarCambio = expressMetodo === 'efectivo' && recibidoNum > 0;
  const cambio = Math.max(recibidoNum - deudaSegura, 0);
  const isExpressRecibidoInsuficiente =
    expressMetodo === 'efectivo' && expressRecibido !== '' && recibidoNum < deudaSegura;

  const fecha = new Date(pedido.fechaEntrega).toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const hora = new Date(pedido.fechaEntrega).toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            onClick={() => !isLoadingEdit && !isSubmitting && onClose()}
            className="fixed inset-0 bg-black/70 backdrop-blur-md z-[70]"
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed right-0 top-0 h-[100dvh] w-full max-w-2xl bg-white dark:bg-gray-900 lya:bg-lya-surface shadow-2xl z-[80] overflow-hidden flex flex-col sm:rounded-l-[2rem] border-l border-white/10 transform-gpu"
          >
            {/* HEADER */}
            <div className="p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/40 flex flex-wrap justify-between items-center gap-3 bg-gray-50/50 dark:bg-black/20 lya:bg-lya-bg/50 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`p-2.5 rounded-2xl text-white shadow-lg shrink-0 ${
                    isVitrina
                      ? 'bg-amber-500 shadow-amber-500/20'
                      : 'bg-emerald-500 lya:bg-lya-primary shadow-emerald-500/20'
                  }`}
                >
                  {isVitrina ? <Store size={22} /> : <ShoppingBasket size={22} />}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg sm:text-xl font-black dark:text-white lya:text-lya-text uppercase tracking-tighter truncate">
                    {pedido.id}
                  </h2>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        pedido.estado === 'entregado'
                          ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300'
                          : pedido.estado === 'cancelado'
                            ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}
                    >
                      PEDIDO {String(pedido.estado || 'pendiente').toUpperCase()}
                    </span>
                    {isVitrina && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-white uppercase tracking-wider">
                        VITRINA
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isActivo && onOpenLabels && (
                  <button
                    type="button"
                    disabled={isLoadingEdit || isSubmitting}
                    onClick={() => onOpenLabels(pedido)}
                    title="Imprimir Etiqueta de este Pedido"
                    className="p-2.5 rounded-xl bg-white dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-orange-500 lya:text-lya-primary hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors shadow-sm disabled:opacity-50"
                  >
                    <ScanBarcode size={18} />
                  </button>
                )}

                {onOpenTicket && (
                  <button
                    type="button"
                    disabled={isLoadingEdit || isSubmitting}
                    onClick={() => onOpenTicket(pedido)}
                    title="Ver Ticket"
                    className="p-2.5 rounded-xl bg-white dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors shadow-sm disabled:opacity-50"
                  >
                    <FileText size={18} />
                  </button>
                )}

                {isActivo && (
                  <button
                    type="button"
                    onClick={handleEditClick}
                    disabled={isLoadingEdit || isSubmitting}
                    className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md shadow-orange-500/20 disabled:opacity-70 disabled:cursor-not-allowed outline-none"
                  >
                    {isLoadingEdit ? <Loader2 size={16} className="animate-spin" /> : <Edit3 size={16} />}
                    <span>{isLoadingEdit ? 'Cargando...' : 'Editar'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isLoadingEdit || isSubmitting}
                  onClick={onClose}
                  className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white bg-white dark:bg-gray-800 lya:bg-lya-bg rounded-full shadow-sm transition-colors outline-none disabled:opacity-50"
                >
                  <X size={22} />
                </button>
              </div>
            </div>

            {/* CUERPO CON SCROLL */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 sm:p-8 space-y-7">
              {/* Galería (compacta en Vitrina si no tiene fotos para mostrar primero lo importante al escanear) */}
              {(!isVitrina || tieneImagenes) && (
                <div className="space-y-3">
                  <label className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Camera size={14} /> Imágenes de Referencia
                  </label>

                  {isImageLoading ? (
                    <div className="w-full h-64 sm:h-80 rounded-[2rem] bg-gray-100/50 dark:bg-gray-800/30 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 dark:border-gray-700">
                      <ImageIcon size={44} className="mb-3 text-emerald-500/50 lya:text-lya-primary/50 animate-bounce" />
                      <p className="text-sm font-bold text-gray-400 lya:text-lya-text/50 animate-pulse">
                        Obteniendo galería en alta calidad...
                      </p>
                    </div>
                  ) : tieneImagenes ? (
                    <div className="space-y-3">
                      <div className="w-full h-72 sm:h-80 rounded-[2rem] overflow-hidden border-4 border-white dark:border-gray-800 shadow-2xl bg-gray-100 dark:bg-black/50 p-2 flex items-center justify-center">
                        <AnimatePresence mode="wait">
                          <motion.img
                            key={activePhotoIdx}
                            initial={{ opacity: 0, scale: 0.98 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.02 }}
                            transition={{ duration: 0.2 }}
                            src={pedido.imagenesReferencia[activePhotoIdx]}
                            alt={`Referencia ${activePhotoIdx + 1}`}
                            className="w-full h-full object-contain drop-shadow-lg rounded-xl"
                          />
                        </AnimatePresence>
                      </div>

                      {pedido.imagenesReferencia.length > 1 && (
                        <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl w-fit">
                          {pedido.imagenesReferencia.map((_, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setActivePhotoIdx(idx)}
                              className={`px-4 py-1.5 rounded-lg text-xs font-black transition-all outline-none ${
                                activePhotoIdx === idx
                                  ? 'bg-white dark:bg-gray-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                                  : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                              }`}
                            >
                              Foto {idx + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-32 rounded-[2rem] bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-200 dark:border-gray-700">
                      <CameraOff size={36} className="mb-1.5 opacity-25" />
                      <p className="text-xs font-semibold">Sin imágenes de referencia</p>
                    </div>
                  )}
                </div>
              )}

              {/* Cliente y Teléfono */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase">Cliente</label>
                  <div className="flex items-center gap-3 text-gray-800 dark:text-gray-100 lya:text-lya-text font-bold">
                    <User size={18} className="text-emerald-500 shrink-0" />
                    <span className="truncate">{pedido.cliente}</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase">Teléfono</label>
                  <div className="flex items-center gap-3 text-gray-800 dark:text-gray-100 lya:text-lya-text font-bold">
                    <Phone size={18} className="text-emerald-500 shrink-0" />
                    <span>{pedido.telefono || 'No registrado'}</span>
                  </div>
                </div>
              </div>

              {/* Seguimiento inteligente en 1 clic por WhatsApp */}
              {isActivo && validWhatsappPhone && (
                <div className="p-4 rounded-[1.75rem] bg-[#25D366]/10 dark:bg-[#25D366]/10 lya:bg-emerald-50/70 border border-[#25D366]/30 dark:border-[#25D366]/25 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                      <MessageCircle size={16} className="text-[#25D366] shrink-0" />
                      <span className="text-[11px] font-black uppercase tracking-wider">
                        WhatsApp del Pedido
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          comprobanteYaEnviado
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {comprobanteYaEnviado ? 'Inicial enviado' : '1er envío'}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-emerald-700/80 dark:text-emerald-300/80">
                        {validWhatsappPhone}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      disabled={isSubmitting || isLoadingEdit}
                      onClick={() => handleWhatsappFollowUp('auto')}
                      className="py-2.5 px-3.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 lya:text-lya-text font-black text-xs flex items-center justify-center gap-2 shadow-sm md:hover:bg-emerald-50 dark:md:hover:bg-emerald-900/20 transition-colors disabled:opacity-50"
                    >
                      {comprobanteYaEnviado ? (
                        <Bell size={15} className="text-[#25D366] shrink-0" />
                      ) : (
                        <Send size={15} className="text-[#25D366] shrink-0" />
                      )}
                      <span className="truncate">
                        {!comprobanteYaEnviado
                          ? 'Enviar Comprobante Inicial'
                          : deudaSegura > 0
                            ? `Recordar Saldo ($${deudaSegura.toFixed(2)})`
                            : 'Recordar Entrega'}
                      </span>
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      disabled={isSubmitting || isLoadingEdit}
                      onClick={() => handleWhatsappFollowUp('ready')}
                      className="py-2.5 px-3.5 rounded-xl bg-[#25D366] md:hover:bg-[#1ebe5d] text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-[#25D366]/25 transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 size={15} className="shrink-0" />
                      <span className="truncate">Avisar que ya está Listo</span>
                    </motion.button>
                  </div>
                </div>
              )}

              {/* Fecha y Entrega */}
              <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg p-5 rounded-[2rem] space-y-4 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-center gap-3">
                    <Calendar className="text-emerald-500 shrink-0" size={20} />
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase">Fecha de Entrega</p>
                      <p className="font-bold dark:text-white lya:text-lya-text capitalize text-sm">{fecha}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Clock className="text-emerald-500 shrink-0" size={20} />
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase">Hora Programada</p>
                      <p className="font-bold dark:text-white lya:text-lya-text text-sm">{hora}</p>
                    </div>
                  </div>
                </div>
                <div className="pt-4 border-t border-gray-200 dark:border-gray-700 lya:border-lya-border/40">
                  <div className="flex items-start gap-3">
                    <MapPin className="text-emerald-500 mt-0.5 shrink-0" size={20} />
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase">Tipo de Entrega</p>
                      <p className="font-bold dark:text-white lya:text-lya-text uppercase text-sm">{pedido.tipoEntrega}</p>
                      {pedido.tipoEntrega === 'domicilio' && pedido.direccion && (
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{pedido.direccion}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Especificaciones */}
              <div className="space-y-4">
                <h3 className="text-sm font-black text-gray-800 dark:text-white lya:text-lya-text uppercase flex items-center gap-2">
                  <Layers size={18} className="text-emerald-500" /> Especificaciones Técnicas
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <p className="text-[10px] font-black text-gray-400 uppercase">Categoría</p>
                    <div className="flex flex-wrap gap-2">
                      {categoriasList.map((cat, idx) => (
                        <span
                          key={idx}
                          className="inline-block bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 px-3 py-1 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800/50"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>

                  {Array.isArray(pedido.porciones) && pedido.porciones.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-gray-400 uppercase">Porciones / Tamaño</p>
                      <div className="flex flex-wrap gap-2">
                        {pedido.porciones.map((p, i) => (
                          <span
                            key={i}
                            className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 px-3 py-1 rounded-xl text-xs font-bold border border-amber-200 dark:border-amber-800/50"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(pedido.saborPan) && pedido.saborPan.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-gray-400 uppercase">Sabores Elegidos</p>
                      <div className="flex flex-wrap gap-2">
                        {pedido.saborPan.map((s, i) => (
                          <span
                            key={i}
                            className="bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 px-3 py-1 rounded-xl text-xs font-bold border border-purple-200 dark:border-purple-800/50"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {pedido.descripcion && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-gray-400 uppercase">Descripción y Notas</p>
                      <div className="bg-emerald-50 dark:bg-emerald-900/10 lya:bg-lya-bg p-4 rounded-2xl border border-emerald-100 dark:border-emerald-500/20 text-gray-700 dark:text-gray-300 lya:text-lya-text italic text-sm">
                        "{pedido.descripcion}"
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Estado de Cuenta */}
              <div className="space-y-3">
                <h3 className="text-sm font-black text-gray-800 dark:text-white lya:text-lya-text uppercase flex items-center gap-2">
                  <DollarSign size={18} className="text-emerald-500" /> Estado de Cuenta
                </h3>
                <div className="bg-white dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 rounded-[2rem] overflow-hidden">
                  <div className="p-4 flex justify-between items-center border-b border-gray-100 dark:border-gray-700">
                    <span className="text-sm font-medium text-gray-500">Costo Total</span>
                    <span className="text-lg font-black dark:text-white lya:text-lya-text">
                      ${(parseFloat(pedido.costoTotal) || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-4 flex justify-between items-center border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-black/10">
                    <span className="text-sm font-medium text-gray-500">Pagado a la fecha</span>
                    <span className="text-lg font-bold text-emerald-600">${finanzas.totalPagado.toFixed(2)}</span>
                  </div>
                  <div
                    className={`p-4 flex justify-between items-center ${
                      finanzas.estaLiquidado
                        ? 'bg-emerald-50 dark:bg-emerald-900/15'
                        : 'bg-rose-50 dark:bg-rose-900/10'
                    }`}
                  >
                    <span
                      className={`text-sm font-bold uppercase tracking-tighter ${
                        finanzas.estaLiquidado ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {finanzas.estaLiquidado ? 'Liquidado al 100%' : 'Deuda Pendiente'}
                    </span>
                    <span
                      className={`text-2xl font-black ${
                        finanzas.estaLiquidado ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      ${deudaSegura.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cuentas para Transferencia */}
              {deudaSegura > 0 && transferInfo?.bank_accounts && transferInfo.bank_accounts.length > 0 && (
                <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <h3 className="text-sm font-black text-gray-800 dark:text-white uppercase flex items-center gap-2">
                    <Landmark size={18} className="text-purple-500" /> Cuentas para Transferencia
                  </h3>

                  {transferInfo?.whatsapp_number && (
                    <div className="mb-3 bg-purple-500/10 border border-purple-500/20 rounded-2xl p-4 flex gap-3 shadow-sm">
                      <div className="bg-purple-500/20 p-2.5 rounded-xl shrink-0 h-fit">
                        <MessageCircle size={22} className="text-purple-600 dark:text-purple-400" />
                      </div>
                      <div>
                        <h4 className="text-[11px] font-black text-purple-800 dark:text-purple-300 uppercase tracking-widest mb-1">
                          Aviso para el Staff
                        </h4>
                        <p className="text-xs text-purple-700 dark:text-purple-400 font-medium leading-relaxed">
                          Pide al cliente que envíe el comprobante al{' '}
                          <b className="text-purple-900 dark:text-purple-200">{transferInfo.whatsapp_number}</b> o que te lo muestre en pantalla.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-3 overflow-x-auto custom-scrollbar pb-3 px-1">
                    {transferInfo.bank_accounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="min-w-[85%] sm:min-w-[280px] p-5 bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/50 rounded-3xl shrink-0 shadow-sm"
                      >
                        <div className="flex items-center gap-2 mb-3">
                          <Smartphone className="text-purple-600 dark:text-purple-400" size={18} />
                          <span className="font-black text-xs text-purple-800 dark:text-purple-300 uppercase">
                            {acc.bank_name}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {acc.account_holder && (
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] text-purple-400 font-bold uppercase shrink-0 mr-2">Titular:</span>
                              <span className="text-sm font-black text-purple-900 dark:text-white truncate" title={acc.account_holder}>
                                {acc.account_holder}
                              </span>
                            </div>
                          )}
                          {acc.account_number && (
                            <div className="flex justify-between items-center border-t border-purple-200/50 dark:border-purple-700/50 pt-2 mt-2">
                              <span className="text-[10px] text-purple-400 font-bold uppercase shrink-0 mr-2">Cuenta/Tarjeta:</span>
                              <span className="text-sm font-mono font-black text-purple-900 dark:text-white tracking-wider">
                                {acc.account_number}
                              </span>
                            </div>
                          )}
                          {acc.clabe && (
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] text-purple-400 font-bold uppercase shrink-0 mr-2">CLABE:</span>
                              <span className="text-sm font-mono font-black text-purple-900 dark:text-white tracking-wider">
                                {acc.clabe}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ============================================================
                PANEL DESLIZABLE EXPRESS: COBRAR RESTANTE Y ENTREGAR (1 PASO)
               ============================================================ */}
            <AnimatePresence>
              {isActivo && showExpressCheckout && !finanzas.estaLiquidado && (
                <motion.form
                  onSubmit={handleConfirmExpressCheckout}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden border-t-2 border-emerald-500/40 bg-emerald-50/60 dark:bg-gray-950/95 lya:bg-lya-bg shrink-0"
                >
                  <div className="p-4 sm:p-5 space-y-3.5 max-h-[52vh] overflow-y-auto custom-scrollbar">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-gray-900 dark:text-white lya:text-lya-text flex items-center gap-1.5">
                          <PackageCheck size={16} className="text-emerald-500" />
                          <span>Liquidar ${deudaSegura.toFixed(2)} y Entregar</span>
                        </h4>
                        {isVitrina && (
                          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                            Opcional: cambia el nombre o teléfono si el cliente lo quiere en su ticket.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setShowExpressCheckout(false)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    {/* Edición rápida de datos de cliente (ideal para vitrina) */}
                    {isVitrina && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          autoComplete="off"
                          value={expressCliente}
                          onChange={(e) => setExpressCliente(e.target.value)}
                          placeholder="Nombre del cliente (opcional)"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-white outline-none focus:border-emerald-500"
                        />
                        <input
                          type="tel"
                          autoComplete="off"
                          value={expressTelefono}
                          onChange={(e) => setExpressTelefono(e.target.value)}
                          placeholder="Teléfono (opcional)"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    )}

                    {/* Método de pago */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setExpressMetodo('efectivo')}
                        className={`py-2.5 px-3 rounded-xl border-2 font-black text-xs flex items-center justify-center gap-2 transition-all ${
                          expressMetodo === 'efectivo'
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-500'
                        }`}
                      >
                        <Banknote size={17} /> Efectivo
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpressMetodo('transferencia')}
                        className={`py-2.5 px-3 rounded-xl border-2 font-black text-xs flex items-center justify-center gap-2 transition-all ${
                          expressMetodo === 'transferencia'
                            ? 'border-purple-500 bg-purple-500/15 text-purple-700 dark:text-purple-300'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-500'
                        }`}
                      >
                        <Smartphone size={17} /> Transferencia
                      </button>
                    </div>

                    {/* Calculadora de cambio (opcional) si paga en efectivo */}
                    {expressMetodo === 'efectivo' && (
                      <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface p-3 rounded-2xl border border-gray-200/80 dark:border-gray-800 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <Wallet size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              autoComplete="off"
                              value={expressRecibido}
                              onChange={(e) => setExpressRecibido(e.target.value)}
                              placeholder={`Recibido (opcional · Exacto $${deudaSegura.toFixed(2)})`}
                              className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-black text-gray-800 dark:text-white outline-none focus:border-emerald-500"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpressRecibido(deudaSegura.toString())}
                            className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-black shrink-0"
                          >
                            Exacto
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex gap-1.5 flex-wrap">
                            {[100, 200, 500, 1000]
                              .filter((v) => v > deudaSegura)
                              .map((val) => (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => setExpressRecibido(val.toString())}
                                  className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-[11px] font-bold"
                                >
                                  ${val}
                                </button>
                              ))}
                          </div>

                          {mostrarCambio && !isExpressRecibidoInsuficiente && (
                            <div className="flex items-center gap-1.5 text-xs font-black text-emerald-700 dark:text-emerald-400">
                              <Calculator size={14} />
                              <span>Cambio: ${cambio.toFixed(2)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting || isExpressRecibidoInsuficiente}
                      className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>Procesando...</span>
                        </>
                      ) : isExpressRecibidoInsuficiente ? (
                        'Efectivo recibido insuficiente'
                      ) : (
                        <>
                          <CheckCircle2 size={18} />
                          <span>Confirmar Cobro (${deudaSegura.toFixed(2)}) y Entregar</span>
                        </>
                      )}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* ============================================================
                BARRA DE ACCIONES FIJA EN EL PIE (ABONAR / COBRAR / ENTREGAR)
               ============================================================ */}
            {isActivo && !showExpressCheckout && (
              <div className="p-4 sm:px-6 sm:py-4 border-t border-gray-100 dark:border-gray-800 lya:border-lya-border/40 bg-white dark:bg-gray-900 lya:bg-lya-surface flex flex-wrap items-center gap-2.5 shrink-0">
                {onCancelar && (
                  <button
                    type="button"
                    disabled={isSubmitting || isLoadingEdit}
                    onClick={() => onCancelar(pedido)}
                    title="Cancelar Pedido"
                    className="p-3 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/35 text-red-500 transition-colors active:scale-95 disabled:opacity-50"
                  >
                    <Ban size={19} />
                  </button>
                )}

                {!finanzas.estaLiquidado ? (
                  <>
                    {onAbonar && (
                      <button
                        type="button"
                        disabled={isSubmitting || isLoadingEdit}
                        onClick={() => onAbonar(pedido)}
                        className="flex-1 py-3 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/25 dark:hover:bg-amber-900/40 lya:bg-lya-bg text-amber-700 dark:text-amber-300 lya:text-lya-text border border-amber-200/80 dark:border-amber-800/50 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
                      >
                        <DollarSign size={17} />
                        <span>Abonar</span>
                      </button>
                    )}

                    {onCobrarYEntregar && (
                      <button
                        type="button"
                        disabled={isSubmitting || isLoadingEdit}
                        onClick={() => setShowExpressCheckout(true)}
                        className="flex-[1.7] py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                      >
                        <PackageCheck size={18} />
                        <span>Cobrar ${deudaSegura.toFixed(2)} y Entregar</span>
                      </button>
                    )}
                  </>
                ) : (
                  onEntregar && (
                    <button
                      type="button"
                      disabled={isSubmitting || isLoadingEdit}
                      onClick={() => onEntregar(pedido)}
                      className="flex-1 py-3.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-600 lya:bg-lya-primary text-white font-black text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                    >
                      <PackageCheck size={19} />
                      <span>Entregar Pedido</span>
                    </button>
                  )
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}