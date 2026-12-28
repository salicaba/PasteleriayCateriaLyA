// src/modules/client/views/TransferenciasView.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Landmark, Copy, Check, MessageCircle, AlertCircle, Settings, Cake, DollarSign,
  CheckCircle2, Ban, FileText
} from 'lucide-react';
import { socket } from '../../../api/socket.js';
import client from '../../../api/client';
import ClientSettingsModal from './components/ClientSettingsModal';
import ClientLoadingScreen from './components/ClientLoadingScreen';
import {
  THEME_CLASSES,
  SIZES,
  getInitialTheme,
  getInitialSize
} from './utils/clientMenuUtils';

export const TransferenciasView = () => {
  const [accounts, setAccounts] = useState([]);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [montoTransferido, setMontoTransferido] = useState('');

  // Estado real del pedido de Pastelería consultado al servidor
  const [orderStatus, setOrderStatus] = useState(null);
  const [orderNotFound, setOrderNotFound] = useState(false);

  // 🔥 CONTEXTO INTELIGENTE POR URL (Pastelería vs. QR Público Cafetería)
  const pasteleriaCtx = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const origen = (params.get('origen') || '').trim().toLowerCase();
    const folio = (params.get('folio') || '').trim().toUpperCase();
    const cliente = (params.get('cliente') || '').trim();
    const rawMonto = parseFloat(params.get('monto'));
    const montoNum = Number.isFinite(rawMonto) && rawMonto > 0 ? rawMonto : 0;

    const isPasteleria = origen === 'pasteleria' || folio.startsWith('PED-');

    return {
      isPasteleria,
      folio,
      cliente,
      montoNum,
    };
  }, []);

  // Valores efectivos (priorizan el estado real en BD sobre los parámetros congelados en URL)
  const effectiveFolio = orderStatus?.id || pasteleriaCtx.folio;
  const effectiveCliente = orderStatus?.cliente || pasteleriaCtx.cliente;
  const effectiveMonto = orderStatus
    ? Number(orderStatus.deuda || 0)
    : pasteleriaCtx.montoNum;

  const isOrderCancelled = Boolean(pasteleriaCtx.isPasteleria && orderStatus?.isCancelled);
  const isOrderLiquidated = Boolean(
    pasteleriaCtx.isPasteleria &&
    orderStatus &&
    !orderStatus.isCancelled &&
    (orderStatus.estaLiquidado || orderStatus.isDelivered)
  );
  const shouldHideAccounts = isOrderCancelled || isOrderLiquidated || orderNotFound;

  const ticketUrl = useMemo(() => {
    if (!effectiveFolio) return '';
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocal) {
      const apiBase = (client.defaults.baseURL || 'http://localhost:3000/api').replace(/\/$/, '');
      return `${apiBase}/pasteleria/ticket/${encodeURIComponent(effectiveFolio)}`;
    }
    return `https://pascaf-lya.vercel.app/api/pasteleria/ticket/${encodeURIComponent(effectiveFolio)}`;
  }, [effectiveFolio]);

  // 🔥 ESTADOS DE CONFIGURACIÓN UNIFICADOS
  const [showSettings, setShowSettings] = useState(false);
  const [themeIndex, setThemeIndex] = useState(getInitialTheme);
  const [sizeIndex, setSizeIndex] = useState(getInitialSize);

  const cycleTheme = () => setThemeIndex((prev) => (prev + 1) % 3);
  const cycleSize = () => setSizeIndex((prev) => (prev + 1) % 3);

  // Título de la pestaña
  useEffect(() => {
    document.title =
      pasteleriaCtx.isPasteleria && effectiveFolio
        ? `𝓛𝔂𝓪 | Transferencia ${effectiveFolio}`
        : '𝓛𝔂𝓪 | Transferencias';
  }, [pasteleriaCtx.isPasteleria, effectiveFolio]);

  // 🔥 EXTRACTOR INTELIGENTE UNIFICADO + TIEMPO REAL
  const fetchSettings = useCallback(async (isInitial = false) => {
    try {
      if (isInitial) setError(false);

      const res = await client.get(`/settings?_t=${Date.now()}`);
      let rawData = res.data;

      if (rawData.data) rawData = rawData.data;

      let parsedAccounts = [];
      let parsedWa = '';

      if (Array.isArray(rawData)) {
        const accObj = rawData.find(item => item.key && (item.key.toLowerCase().includes('cuenta') || item.key.toLowerCase().includes('bank')));
        const waObj = rawData.find(item => item.key && item.key.toLowerCase().includes('whatsapp'));

        if (accObj) {
          try { parsedAccounts = typeof accObj.value === 'string' ? JSON.parse(accObj.value) : accObj.value; } catch (e) {}
        } else if (rawData.length > 0 && (rawData[0].banco || rawData[0].bank_name)) {
          parsedAccounts = rawData;
        }
        if (waObj) parsedWa = waObj.value;
      } else if (typeof rawData === 'object') {
        parsedAccounts = rawData.bank_accounts || rawData.cuentasBancarias || rawData.bankAccounts || rawData.cuentas || [];
        if (typeof parsedAccounts === 'string') {
          try { parsedAccounts = JSON.parse(parsedAccounts); } catch (e) { parsedAccounts = []; }
        }
        parsedWa = rawData.whatsapp_number || rawData.whatsappComprobantes || rawData.whatsapp || rawData.telefono || '';
      }

      setAccounts(Array.isArray(parsedAccounts) ? parsedAccounts : []);
      setError(false);

      let cleanWa = String(parsedWa).replace(/\D/g, '');
      if (cleanWa.length === 10) cleanWa = '52' + cleanWa;
      setWhatsappNumber(cleanWa);
    } catch (err) {
      console.error('Error al cargar configuraciones:', err);
      if (isInitial) setError(true);
    }
  }, []);

  // 🔥 CONSULTA EN VIVO DEL ESTADO DEL PEDIDO DE PASTELERÍA
  const fetchOrderStatus = useCallback(async () => {
    if (!pasteleriaCtx.isPasteleria || !pasteleriaCtx.folio) return;
    try {
      const res = await client.get(
        `/pasteleria/ticket/${encodeURIComponent(pasteleriaCtx.folio)}/status?_t=${Date.now()}`
      );
      if (res.data?.data) {
        setOrderStatus(res.data.data);
        setOrderNotFound(false);
      }
    } catch (err) {
      if (err?.response?.status === 404) {
        setOrderStatus(null);
        setOrderNotFound(true);
      } else {
        console.warn('No se pudo verificar el estado en vivo del pedido:', err);
      }
    }
  }, [pasteleriaCtx.isPasteleria, pasteleriaCtx.folio]);

  // Carga inicial en paralelo para evitar parpadeo de cuentas en pedidos ya liquidados/cancelados
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      try {
        const tasks = [fetchSettings(true)];
        if (pasteleriaCtx.isPasteleria && pasteleriaCtx.folio) {
          tasks.push(fetchOrderStatus());
        }
        await Promise.all(tasks);
      } finally {
        if (active) setLoading(false);
      }
    };

    init();

    const handleSettingsUpdate = () => fetchSettings(false);

    const handlePasteleriaUpdate = (payload) => {
      if (!pasteleriaCtx.isPasteleria || !pasteleriaCtx.folio) return;
      const target = pasteleriaCtx.folio;
      const targetWithPrefix = target.startsWith('PED-') ? target : `PED-${target}`;
      const incomingId = String(payload?.pedido?.id || '').toUpperCase();

      if (incomingId && (incomingId === target || incomingId === targetWithPrefix)) {
        fetchOrderStatus();
        return;
      }
      if (
        payload?.action === 'batch_cancelled' &&
        Array.isArray(payload?.ids) &&
        payload.ids.some((id) => {
          const norm = String(id || '').toUpperCase();
          return norm === target || norm === targetWithPrefix;
        })
      ) {
        fetchOrderStatus();
        return;
      }
      if (!payload?.pedido && !payload?.action) {
        fetchOrderStatus();
      }
    };

    socket.on('config:update', handleSettingsUpdate);
    socket.on('business_config_updated', handleSettingsUpdate);
    socket.on('pasteleria:updated', handlePasteleriaUpdate);

    return () => {
      active = false;
      socket.off('config:update', handleSettingsUpdate);
      socket.off('business_config_updated', handleSettingsUpdate);
      socket.off('pasteleria:updated', handlePasteleriaUpdate);
    };
  }, [fetchSettings, fetchOrderStatus, pasteleriaCtx.isPasteleria, pasteleriaCtx.folio]);

  // Aplicar Tema + Status bar móvil
  useEffect(() => {
    const root = window.document.documentElement;
    const activeThemeClass = THEME_CLASSES[themeIndex] || THEME_CLASSES[2];
    root.classList.remove('light', 'dark', 'theme-lya');
    root.classList.add(activeThemeClass);
    localStorage.setItem('lya_client_theme', themeIndex);

    let metaThemeColor = document.querySelector("meta[name='theme-color']");
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.name = 'theme-color';
      document.head.appendChild(metaThemeColor);
    }
    if (activeThemeClass === 'dark') {
      metaThemeColor.content = '#111827';
    } else if (activeThemeClass === 'theme-lya') {
      metaThemeColor.content = '#FAF6F0';
    } else {
      metaThemeColor.content = '#F9FAFB';
    }
  }, [themeIndex]);

  // Aplicar Tamaño de Letra
  useEffect(() => {
    document.documentElement.style.fontSize = SIZES[sizeIndex]?.val || SIZES[0].val;
    localStorage.setItem('lya_client_size', sizeIndex);
  }, [sizeIndex]);

  // 🔥 ESCUDO ANTI-INSTALACIÓN: Bloquea el banner nativo de Chrome/Android para instalar la PWA
  useEffect(() => {
    const preventInstallPrompt = (e) => {
      e.preventDefault();
    };
    window.addEventListener('beforeinstallprompt', preventInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', preventInstallPrompt);
  }, []);

  const handleCopy = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Error copiando al portapapeles', err);
    }
  };

  // 🚀 MENSAJE DE WHATSAPP INTELIGENTE (Homologado: Pastelería vs. Cafetería)
  const handleWhatsApp = () => {
    if (!whatsappNumber || shouldHideAccounts) return;

    let rawMessage = '';

    if (pasteleriaCtx.isPasteleria) {
      const montoIngresado = parseFloat(montoTransferido);
      const tieneMontoValido = Number.isFinite(montoIngresado) && montoIngresado > 0;

      let montoLinea = '💵 *Monto transferido:* $[Escribe el monto]';
      if (tieneMontoValido) {
        if (effectiveMonto > 0) {
          const etiquetaPago =
            montoIngresado >= effectiveMonto - 0.009 ? 'Liquidación' : 'Abono';
          montoLinea = `💵 *Monto transferido:* $${montoIngresado.toFixed(2)} (${etiquetaPago})`;
        } else {
          montoLinea = `💵 *Monto transferido:* $${montoIngresado.toFixed(2)}`;
        }
      } else if (effectiveMonto > 0) {
        montoLinea = `💵 *Monto transferido:* $[Escribe el monto] (Saldo pendiente: $${effectiveMonto.toFixed(2)})`;
      }

      const lines = [
        '¡Hola! Envío mi comprobante de transferencia para mi pedido de *Pastelería 𝓛𝔂𝓪* 🎂',
        '',
        ...(effectiveFolio ? [`🧾 *Folio:* ${effectiveFolio}`] : []),
        `👤 *Cliente:* ${effectiveCliente || '[Escribe tu nombre]'}`,
        montoLinea,
        '',
        'Adjunto el comprobante:',
      ];
      rawMessage = lines.join('\n');
    } else {
      rawMessage =
        `¡Hola! Envío mi comprobante de transferencia para mi consumo en *Cafetería 𝓛𝔂𝓪* ☕\n\n` +
        `👤 *Cliente:* [Escribe tu nombre]\n` +
        `🧾 *Mesa / Orden:* [Ej. Mesa 4 o Para llevar]\n` +
        `💵 *Monto transferido:* $[Escribe el monto]\n\n` +
        `Adjunto el comprobante:`;
    }

    const waUrl = `https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${encodeURIComponent(rawMessage)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // PANTALLA DE CARGA UNIFICADA
  if (loading) {
    return (
      <ClientLoadingScreen
        title="Datos de Transferencia"
        subtitle={
          pasteleriaCtx.isPasteleria && pasteleriaCtx.folio
            ? 'Verificando estado de tu pedido...'
            : 'Obteniendo cuentas bancarias...'
        }
      />
    );
  }

  if (!shouldHideAccounts && (error || accounts.length === 0)) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-6 text-center">
        <AlertCircle size={48} className="text-gray-300 dark:text-gray-700 lya:text-lya-text/30 mb-4" />
        <h2 className="text-xl font-black text-gray-800 dark:text-white lya:text-lya-text mb-2">No hay cuentas disponibles</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 lya:text-lya-text/60 text-center">En este momento no hay información de transferencias registrada.</p>
      </div>
    );
  }

  return (
    /* 🔥 PILAR 1: Raíz estrictamente bloqueada (Anti-Ghost Scroll) */
    <div className="h-[100dvh] w-full flex flex-col bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg overflow-hidden relative transition-colors duration-300">
      
      {/* 🔥 BOTÓN DE AJUSTES FLOTANTE (Pilar 2: whileTap, md:hover) */}
      <motion.button 
        whileTap={{ scale: 0.9 }}
        onClick={() => setShowSettings(true)}
        className="fixed top-4 right-4 z-40 p-3 bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-full shadow-lg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:bg-gray-50 dark:md:hover:bg-gray-700 lya:md:hover:bg-lya-bg transition-colors outline-none focus:ring-2 focus:ring-emerald-500"
      >
        <Settings size={24} className="animate-spin-slow" style={{ animationDuration: '4s' }} />
      </motion.button>

      {/* 🔥 PILAR 1: Contenedor interno habilitado para Scroll */}
      <div className="flex-1 overflow-y-auto custom-scrollbar w-full flex flex-col items-center py-12 px-4 sm:px-6">
        
        {/* HEADER LOGO */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ duration: 0.4, ease: "easeOut" }} 
          className="text-center mb-8 w-full max-w-md mt-6 shrink-0"
        >
          <div className={`mx-auto w-16 h-16 rounded-[1.5rem] flex items-center justify-center mb-4 shadow-inner ${
            isOrderCancelled
              ? 'bg-red-500/10 dark:bg-red-500/20 text-red-500'
              : 'bg-emerald-500/10 dark:bg-emerald-500/20 lya:bg-lya-primary/10 text-emerald-500 lya:text-lya-primary'
          }`}>
            {isOrderCancelled ? (
              <Ban size={32} />
            ) : isOrderLiquidated ? (
              <CheckCircle2 size={32} />
            ) : pasteleriaCtx.isPasteleria ? (
              <Cake size={32} />
            ) : (
              <Landmark size={32} />
            )}
          </div>
          <h1 className="text-4xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tighter" style={{ fontFamily: 'Times New Roman, serif', fontStyle: 'italic' }}>
            𝓛𝔂𝓪
          </h1>
          <p className="text-xs font-black uppercase tracking-widest text-gray-400 lya:text-lya-text/50 mt-2 text-center">
            {pasteleriaCtx.isPasteleria
              ? 'Transferencia · Pedido de Pastelería'
              : 'Datos para Transferencia'}
          </p>
        </motion.div>

        {/* 🔒 ESTADOS FINALES DE PASTELERÍA (OCULTAN CUENTAS BANCARIAS) */}
        {isOrderLiquidated ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-7 shadow-xl border-2 border-emerald-500/30 text-center space-y-4 shrink-0"
          >
            <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 size={30} strokeWidth={2.5} />
            </div>
            <div className="space-y-1.5">
              <span className="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                {orderStatus.isDelivered ? 'Entregado y Liquidado' : 'Liquidado al 100%'}
              </span>
              <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text">
                ¡Tu pedido ya está pagado!
              </h2>
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 leading-relaxed px-2">
                El pedido <b className="font-mono text-gray-800 dark:text-gray-200">{effectiveFolio}</b>
                {effectiveCliente ? ` de ${effectiveCliente}` : ''} no tiene saldo pendiente. No es necesario realizar ninguna transferencia adicional.
              </p>
            </div>

            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 lya:bg-lya-bg rounded-2xl p-4 border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-700/80 dark:text-emerald-300/80 uppercase tracking-wider">Total Pagado</span>
              <span className="text-lg font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                ${Number(orderStatus.costoTotal || 0).toFixed(2)}
              </span>
            </div>

            {ticketUrl && (
              <motion.a
                whileTap={{ scale: 0.95 }}
                href={ticketUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider bg-gray-900 dark:bg-white lya:bg-lya-primary text-white dark:text-gray-900 lya:text-white shadow-lg no-underline"
              >
                <FileText size={16} />
                <span>Ver mi Comprobante Digital</span>
              </motion.a>
            )}
          </motion.div>
        ) : isOrderCancelled ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-7 shadow-xl border-2 border-red-500/30 text-center space-y-4 shrink-0"
          >
            <div className="mx-auto w-14 h-14 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
              <Ban size={30} strokeWidth={2.5} />
            </div>
            <div className="space-y-1.5">
              <span className="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/50">
                Pedido Cancelado
              </span>
              <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text">
                Este folio fue cancelado
              </h2>
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 leading-relaxed px-2">
                El pedido <b className="font-mono text-gray-800 dark:text-gray-200">{effectiveFolio}</b> fue cancelado. Por favor, no realices pagos ni transferencias para este folio.
              </p>
            </div>

            {ticketUrl && (
              <motion.a
                whileTap={{ scale: 0.95 }}
                href={ticketUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-lg no-underline"
              >
                <FileText size={16} />
                <span>Ver Comprobante de Cancelación</span>
              </motion.a>
            )}
          </motion.div>
        ) : orderNotFound ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-7 shadow-xl border border-gray-200 dark:border-gray-800 text-center space-y-3 shrink-0"
          >
            <AlertCircle size={40} className="mx-auto text-amber-500" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text">
              Folio no encontrado
            </h2>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 leading-relaxed">
              No encontramos el pedido <b className="font-mono">{pasteleriaCtx.folio}</b>. Verifica tu enlace o contáctanos antes de transferir.
            </p>
          </motion.div>
        ) : (
          <>
            {/* TARJETA DE REFERENCIA PARA PEDIDOS DE PASTELERÍA */}
            {pasteleriaCtx.isPasteleria && (effectiveFolio || effectiveCliente || effectiveMonto > 0) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="w-full max-w-md mb-6 shrink-0 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-5 shadow-md border-2 border-emerald-500/25 dark:border-emerald-500/20 lya:border-lya-primary/30 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 lya:text-lya-primary">
                    Resumen de tu Pedido
                  </span>
                  {effectiveMonto > 0 && (
                    <span className="text-base font-black text-gray-900 dark:text-white lya:text-lya-text tabular-nums">
                      Resta: ${effectiveMonto.toFixed(2)}
                    </span>
                  )}
                </div>

                {effectiveCliente && (
                  <p className="text-sm font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text truncate">
                    Cliente: <span className="font-black">{effectiveCliente}</span>
                  </p>
                )}

                {orderStatus && orderStatus.totalPagado > 0 && (
                  <div className="flex items-center justify-between text-[11px] font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 px-1">
                    <span>Total: ${Number(orderStatus.costoTotal || 0).toFixed(2)}</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Abonado: ${Number(orderStatus.totalPagado || 0).toFixed(2)}
                    </span>
                  </div>
                )}

                {effectiveFolio && (
                  <div className="bg-emerald-50/70 dark:bg-emerald-950/30 lya:bg-lya-bg p-3 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/40 lya:border-lya-border/40 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-black uppercase text-emerald-700/80 dark:text-emerald-400/80 lya:text-lya-text/60">
                        Concepto de pago (Folio)
                      </span>
                      <span className="font-mono font-black text-sm text-gray-900 dark:text-white lya:text-lya-text tracking-wider block truncate">
                        {effectiveFolio}
                      </span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handleCopy(effectiveFolio, 'folio-concepto')}
                      className={`shrink-0 p-2.5 rounded-xl transition-colors outline-none ${
                        copiedId === 'folio-concepto'
                          ? 'bg-emerald-500 lya:bg-lya-primary text-white shadow-md'
                          : 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-emerald-600 dark:text-emerald-400 lya:text-lya-primary border border-emerald-200 dark:border-emerald-800/60 shadow-sm'
                      }`}
                      title="Copiar folio para concepto"
                    >
                      {copiedId === 'folio-concepto' ? <Check size={16} /> : <Copy size={16} />}
                    </motion.button>
                  </div>
                )}
              </motion.div>
            )}

            {/* LISTA DE CUENTAS DIRECTAS (Sin Acordeón) */}
            <div className="w-full max-w-md space-y-6 shrink-0">
              <AnimatePresence>
                {accounts.map((acc, index) => {
                  const banco = acc.bank_name || acc.banco || 'Banco';
                  const titular = acc.account_holder || acc.titular;
                  const cuenta = acc.account_number || acc.cuenta;
                  const clabe = acc.clabe;

                  return (
                    <motion.div 
                      key={acc.id || index}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: "easeOut", delay: index * 0.1 }}
                      className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-6 shadow-xl shadow-gray-200/50 dark:shadow-none border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 lya:bg-lya-primary/5 rounded-bl-[100%] pointer-events-none" />
                      
                      <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text mb-4 flex items-center gap-2 truncate">
                        <div className="w-2 h-6 bg-emerald-500 lya:bg-lya-primary rounded-full shrink-0" /> 
                        <span className="truncate">{banco}</span>
                      </h3>
                      
                      <div className="space-y-4 relative z-10">
                        {titular && (
                          <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg p-3 rounded-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/30">
                            <span className="block text-[10px] font-black uppercase text-gray-400 lya:text-lya-text/50 mb-1">Titular de la cuenta</span>
                            <span className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text text-sm block truncate">{titular}</span>
                          </div>
                        )}

                        {cuenta && (
                          <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg p-3 rounded-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex justify-between items-center gap-4">
                            <div className="flex-1 min-w-0">
                              <span className="block text-[10px] font-black uppercase text-gray-400 lya:text-lya-text/50 mb-1">Número de Cuenta / Tarjeta</span>
                              <span className="font-mono font-black text-gray-900 dark:text-white lya:text-lya-text tracking-widest truncate block">{cuenta}</span>
                            </div>
                            <motion.button 
                              whileTap={{ scale: 0.9 }}
                              onClick={() => handleCopy(cuenta, `acc-${acc.id || index}`)}
                              className={`shrink-0 p-3 rounded-xl transition-colors outline-none ${copiedId === `acc-${acc.id || index}` ? 'bg-emerald-500 lya:bg-lya-primary text-white shadow-md' : 'bg-white dark:bg-gray-700 lya:bg-lya-surface text-gray-500 dark:text-gray-300 lya:text-lya-text border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 shadow-sm md:hover:border-emerald-500 lya:md:hover:border-lya-primary'}`}
                            >
                              {copiedId === `acc-${acc.id || index}` ? <Check size={18} /> : <Copy size={18} />}
                            </motion.button>
                          </div>
                        )}

                        {clabe && (
                          <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg p-3 rounded-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex justify-between items-center gap-4">
                            <div className="flex-1 min-w-0">
                              <span className="block text-[10px] font-black uppercase text-gray-400 lya:text-lya-text/50 mb-1">CLABE Interbancaria</span>
                              <span className="font-mono font-black text-gray-900 dark:text-white lya:text-lya-text tracking-widest truncate block">{clabe}</span>
                            </div>
                            <motion.button 
                              whileTap={{ scale: 0.9 }}
                              onClick={() => handleCopy(clabe, `clabe-${acc.id || index}`)}
                              className={`shrink-0 p-3 rounded-xl transition-colors outline-none ${copiedId === `clabe-${acc.id || index}` ? 'bg-emerald-500 lya:bg-lya-primary text-white shadow-md' : 'bg-white dark:bg-gray-700 lya:bg-lya-surface text-gray-500 dark:text-gray-300 lya:text-lya-text border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 shadow-sm md:hover:border-emerald-500 lya:md:hover:border-lya-primary'}`}
                            >
                              {copiedId === `clabe-${acc.id || index}` ? <Check size={18} /> : <Copy size={18} />}
                            </motion.button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* WHATSAPP FOOTER CON MENSAJE ESTRUCTURADO HOMOLOGADO */}
            {whatsappNumber && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }} 
                animate={{ opacity: 1, y: 0 }} 
                transition={{ duration: 0.4, ease: "easeOut", delay: 0.2 }}
                className="mt-8 w-full max-w-md shrink-0 bg-emerald-50 dark:bg-emerald-900/20 lya:bg-lya-primary/10 border border-emerald-100 dark:border-emerald-800/50 lya:border-lya-primary/20 rounded-[2rem] p-6 text-center shadow-sm"
              >
                <div className="mx-auto w-12 h-12 bg-emerald-100 dark:bg-emerald-800/50 lya:bg-lya-primary/20 rounded-full flex items-center justify-center mb-3 text-emerald-600 dark:text-emerald-400 lya:text-lya-primary">
                  <MessageCircle size={24} />
                </div>
                <h4 className="font-black text-emerald-800 dark:text-emerald-300 lya:text-lya-text text-sm uppercase tracking-wider mb-2 text-center">Envía tu comprobante</h4>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400/80 lya:text-lya-text/70 mb-4 leading-relaxed text-center">
                  {pasteleriaCtx.isPasteleria ? (
                    <>
                      Por favor, coloca tu folio{' '}
                      <b className="font-mono">{effectiveFolio || 'de pedido'}</b> en el concepto de tu transferencia y envíanos tu comprobante para aplicarlo a tu cuenta.
                    </>
                  ) : (
                    'Por favor, no olvides escribir tu número de mesa o nombre en el concepto de tu transferencia y enviarnos tu comprobante.'
                  )}
                </p>

                {/* Campo opcional de monto transferido (solo para pedidos de Pastelería) */}
                {pasteleriaCtx.isPasteleria && (
                  <div className="mb-4 text-left space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <label
                        htmlFor="monto-transferido-input"
                        className="text-[10px] font-black uppercase tracking-wider text-emerald-700/80 dark:text-emerald-300/80 lya:text-lya-text/60"
                      >
                        ¿Cuánto transferiste? (opcional)
                      </label>
                      {effectiveMonto > 0 && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setMontoTransferido(effectiveMonto.toFixed(2))}
                          className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-emerald-500/15 dark:bg-emerald-500/20 lya:bg-lya-primary/15 text-emerald-700 dark:text-emerald-300 lya:text-lya-primary transition-colors outline-none"
                        >
                          Liquidar (${effectiveMonto.toFixed(2)})
                        </motion.button>
                      )}
                    </div>
                    <div className="relative">
                      <DollarSign
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-600/70 dark:text-emerald-400/70 lya:text-lya-text/50 pointer-events-none"
                      />
                      <input
                        id="monto-transferido-input"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={montoTransferido}
                        onChange={(e) => setMontoTransferido(e.target.value)}
                        placeholder={
                          effectiveMonto > 0
                            ? `Ej. 500 o ${effectiveMonto.toFixed(2)}`
                            : 'Ej. 500.00'
                        }
                        className="w-full pl-9 pr-4 py-3 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-emerald-200 dark:border-emerald-800/60 lya:border-lya-border/40 text-sm font-black text-gray-900 dark:text-white lya:text-lya-text placeholder:font-medium placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-emerald-500/30 lya:focus:ring-lya-primary/30 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                  </div>
                )}

                <motion.button 
                  whileTap={{ scale: 0.95 }}
                  onClick={handleWhatsApp}
                  className="inline-flex items-center justify-center gap-2 w-full py-3.5 bg-emerald-500 lya:bg-lya-primary md:hover:bg-emerald-600 lya:md:hover:opacity-90 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/30 lya:shadow-lya-primary/30 transition-all outline-none"
                >
                  <MessageCircle size={18} strokeWidth={2.5} />
                  <span>Abrir WhatsApp</span>
                </motion.button>
              </motion.div>
            )}
          </>
        )}

        <div className="mt-10 mb-6 opacity-30 pointer-events-none shrink-0 text-center">
           <h1 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text" style={{ fontFamily: 'Times New Roman, serif', fontStyle: 'italic' }}>𝓛𝔂𝓪</h1>
        </div>
      </div>

      {/* MODAL DE AJUSTES UNIFICADO (SIN ABANDONAR MESA) */}
      <AnimatePresence>
        {showSettings && (
          <ClientSettingsModal
            themeIndex={themeIndex}
            sizeIndex={sizeIndex}
            cycleTheme={cycleTheme}
            cycleSize={cycleSize}
            onClose={() => setShowSettings(false)}
            showLogout={false}
          />
        )}
      </AnimatePresence>

    </div>
  );
};

export default TransferenciasView;