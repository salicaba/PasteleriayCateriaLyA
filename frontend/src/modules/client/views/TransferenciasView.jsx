// src/modules/client/views/TransferenciasView.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Landmark, Copy, Check, MessageCircle, AlertCircle, Settings 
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

  // 🔥 ESTADOS DE CONFIGURACIÓN UNIFICADOS
  const [showSettings, setShowSettings] = useState(false);
  const [themeIndex, setThemeIndex] = useState(getInitialTheme);
  const [sizeIndex, setSizeIndex] = useState(getInitialSize);

  const cycleTheme = () => setThemeIndex((prev) => (prev + 1) % 3);
  const cycleSize = () => setSizeIndex((prev) => (prev + 1) % 3);

  // Título de la pestaña
  useEffect(() => {
    document.title = '𝓛𝔂𝓪 | Transferencias';
  }, []);

  // 🔥 EXTRACTOR INTELIGENTE UNIFICADO + TIEMPO REAL
  const fetchSettings = useCallback(async (isInitial = false) => {
    try {
      if (isInitial) {
        setLoading(true);
        setError(false);
      }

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
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings(true);

    const handleRealtimeUpdate = () => fetchSettings(false);

    socket.on('config:update', handleRealtimeUpdate);
    socket.on('business_config_updated', handleRealtimeUpdate);

    return () => {
      socket.off('config:update', handleRealtimeUpdate);
      socket.off('business_config_updated', handleRealtimeUpdate);
    };
  }, [fetchSettings]);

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

  // 🚀 MENSAJE DE WHATSAPP SIMPLIFICADO PARA QR PÚBLICO
  const handleWhatsApp = () => {
    if (!whatsappNumber) return;

    const text = encodeURIComponent(
      `¡Hola! Envío mi comprobante de pago por transferencia.\n\n` +
      `💳 *Cliente:* [Escribe tu nombre]\n` +
      `🧾 *Mesa / Orden:* [Ej. Mesa 4 o Para llevar]\n` +
      `💵 *Total Pagado:* $[Escribe el monto]\n\n` +
      `Adjunto el comprobante:`
    );

    const waUrl = `https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${text}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // PANTALLA DE CARGA UNIFICADA
  if (loading) {
    return (
      <ClientLoadingScreen
        title="Datos de Transferencia"
        subtitle="Obteniendo cuentas bancarias..."
      />
    );
  }

  if (error || accounts.length === 0) {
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
          className="text-center mb-10 w-full max-w-md mt-6 shrink-0"
        >
          <div className="mx-auto w-16 h-16 bg-emerald-500/10 dark:bg-emerald-500/20 lya:bg-lya-primary/10 rounded-[1.5rem] flex items-center justify-center mb-4 text-emerald-500 lya:text-lya-primary shadow-inner">
            <Landmark size={32} />
          </div>
          <h1 className="text-4xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tighter" style={{ fontFamily: 'Times New Roman, serif', fontStyle: 'italic' }}>
            𝓛𝔂𝐚
          </h1>
          <p className="text-xs font-black uppercase tracking-widest text-gray-400 lya:text-lya-text/50 mt-2 text-center">Datos para Transferencia</p>
        </motion.div>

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
              Por favor, no olvides escribir tu número de mesa o nombre en el concepto de tu transferencia y enviarnos tu comprobante.
            </p>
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

        <div className="mt-10 mb-6 opacity-30 pointer-events-none shrink-0 text-center">
           <h1 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text" style={{ fontFamily: 'Times New Roman, serif', fontStyle: 'italic' }}>𝓛𝔂𝐚</h1>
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