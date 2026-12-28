// frontend/src/modules/admin/views/settings-tabs/HardwareTab.jsx
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Printer,
  Wifi,
  Usb,
  RefreshCw,
  AlertCircle,
  Barcode,
  Keyboard,
  Loader2,
  Power,
  PowerOff,
  Check,
  CheckCircle2,
  X,
} from 'lucide-react';
import client from '../../../../api/client';
import { socket } from '../../../../api/socket';
import { CustomSelectDropdown } from '../../../../components/CustomSelectDropdown';
import { useBarcodeScanner } from '../../../../hooks/useBarcodeScanner';

export const HardwareTab = ({ showNotification, globalScroll }) => {
  // 🔥 Añadimos "enabled" por defecto en false
  const [printerConfig, setPrinterConfig] = useState({ enabled: false, type: 'usb', interface: '' });
  const [barcodeConfig, setBarcodeConfig] = useState({ autoAdd: true });
  const [testInputValue, setTestInputValue] = useState('');
  const [scanResult, setScanResult] = useState(null);

  const [isScanning, setIsScanning] = useState(false);
  const [isTestingPrint, setIsTestingPrint] = useState(false);
  const [detectedPorts, setDetectedPorts] = useState([]);
  const [printerStatus, setPrinterStatus] = useState('unknown');

  // 🔥 Estado discreto de autoguardado ('idle' | 'saving' | 'saved' | 'error')
  const [saveStatus, setSaveStatus] = useState('idle');
  const [fetching, setFetching] = useState(true);

  const portOptions = detectedPorts.map((port) => ({
    value: port,
    label: port,
  }));

  // Refs para autoguardado sin condiciones de carrera ni bucles de socket
  const latestConfigRef = useRef({
    printer_config: { enabled: false, type: 'usb', interface: '' },
    barcode_config: { autoAdd: true },
  });
  const debounceTimerRef = useRef(null);
  const savedBadgeTimerRef = useRef(null);
  const isSavingRef = useRef(false);
  const needsResaveRef = useRef(false);
  const isMountedRef = useRef(true);

  // 🔫 Prueba real del hook global (sin necesidad de hacer clic en el input)
  useBarcodeScanner({
    enabled: !fetching,
    onScan: (scannedCode) => {
      setScanResult({
        code: scannedCode,
        rawCode: scannedCode,
        source: 'global',
        normalizedDash: false,
        at: new Date().toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    },
  });

  const handleTestInputKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== 'Tab') return;
    const raw = testInputValue.trim();
    if (!raw) return;

    e.preventDefault();
    const normalized = raw.replace(/['´]/g, '-');

    setScanResult({
      code: normalized,
      rawCode: raw,
      source: 'input',
      normalizedDash: normalized !== raw,
      at: new Date().toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    });
    setTestInputValue('');
  };

  useEffect(() => {
    isMountedRef.current = true;
    fetchHardwareConfig(true);

    return () => {
      isMountedRef.current = false;
      if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
      // Si el usuario sale de la pestaña mientras había un texto pendiente de guardar, se guarda de inmediato
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        persistHardwareConfig();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 🔥 SINCRONIZACIÓN EN TIEMPO REAL VÍA SOCKET.IO (Anti-bucle y sin pisar edición local)
  useEffect(() => {
    const applyIncomingConfig = (data) => {
      if (!data) return;
      if (isSavingRef.current || debounceTimerRef.current) return;

      const currentPrinter = latestConfigRef.current.printer_config;
      const currentBarcode = latestConfigRef.current.barcode_config;

      let nextPrinter = currentPrinter;
      let nextBarcode = currentBarcode;
      let printerChanged = false;
      let barcodeChanged = false;

      if (data.printer_config && typeof data.printer_config === 'object') {
        const mergedPrinter = { enabled: false, type: 'usb', interface: '', ...data.printer_config };
        if (JSON.stringify(mergedPrinter) !== JSON.stringify(currentPrinter)) {
          nextPrinter = mergedPrinter;
          printerChanged = true;
        }
      }

      if (data.barcode_config && typeof data.barcode_config === 'object') {
        const mergedBarcode = { autoAdd: true, ...data.barcode_config };
        if (JSON.stringify(mergedBarcode) !== JSON.stringify(currentBarcode)) {
          nextBarcode = mergedBarcode;
          barcodeChanged = true;
        }
      }

      if (printerChanged || barcodeChanged) {
        latestConfigRef.current = {
          printer_config: nextPrinter,
          barcode_config: nextBarcode,
        };
        if (printerChanged) {
          setPrinterConfig(nextPrinter);
          setPrinterStatus('unknown');
        }
        if (barcodeChanged) {
          setBarcodeConfig(nextBarcode);
        }
      }
    };

    const handleConfigUpdate = (updates) => {
      applyIncomingConfig(updates);
    };

    const handleReconnect = () => {
      if (!isSavingRef.current && !debounceTimerRef.current) {
        fetchHardwareConfig(false);
      }
    };

    socket.on('config:update', handleConfigUpdate);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('config:update', handleConfigUpdate);
      socket.off('connect', handleReconnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchHardwareConfig = async (isInitialLoad = true) => {
    if (isInitialLoad) setFetching(true);
    try {
      const res = await client.get('/settings');
      if (res.data) {
        const nextPrinter = res.data.printer_config
          ? { enabled: false, type: 'usb', interface: '', ...res.data.printer_config }
          : { enabled: false, type: 'usb', interface: '' };
        const nextBarcode = res.data.barcode_config
          ? { autoAdd: true, ...res.data.barcode_config }
          : { autoAdd: true };

        latestConfigRef.current = {
          printer_config: nextPrinter,
          barcode_config: nextBarcode,
        };
        setPrinterConfig(nextPrinter);
        setBarcodeConfig(nextBarcode);
      }
    } catch (err) {
      if (isInitialLoad) {
        showNotification('error', 'Error al obtener la configuración de hardware');
      }
    } finally {
      if (isInitialLoad) setFetching(false);
    }
  };

  const persistHardwareConfig = async () => {
    if (isSavingRef.current) {
      needsResaveRef.current = true;
      return;
    }

    isSavingRef.current = true;
    if (isMountedRef.current) setSaveStatus('saving');

    try {
      let shouldContinue = true;
      while (shouldContinue) {
        needsResaveRef.current = false;
        const snapshot = {
          printer_config: { ...latestConfigRef.current.printer_config },
          barcode_config: { ...latestConfigRef.current.barcode_config },
        };

        const current = await client.get('/settings');
        const payload = {
          ...current.data,
          printer_config: snapshot.printer_config,
          barcode_config: snapshot.barcode_config,
        };

        await client.put('/settings', payload);
        shouldContinue = needsResaveRef.current;
      }

      if (isMountedRef.current) {
        setSaveStatus('saved');
        if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
        savedBadgeTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) setSaveStatus('idle');
        }, 2500);
      }
    } catch (e) {
      if (isMountedRef.current) {
        setSaveStatus('error');
        showNotification('error', 'Error de base de datos al guardar ajustes');
      }
    } finally {
      isSavingRef.current = false;
    }
  };

  const scheduleAutoSave = (debounce = false) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (debounce) {
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        persistHardwareConfig();
      }, 600);
    } else {
      persistHardwareConfig();
    }
  };

  const flushPendingSave = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      persistHardwareConfig();
    }
  };

  const updatePrinterConfig = (patch, { debounce = false } = {}) => {
    const nextPrinter = { ...latestConfigRef.current.printer_config, ...patch };
    latestConfigRef.current = {
      ...latestConfigRef.current,
      printer_config: nextPrinter,
    };
    setPrinterConfig(nextPrinter);
    scheduleAutoSave(debounce);
  };

  const updateBarcodeConfig = (patch) => {
    const nextBarcode = { ...latestConfigRef.current.barcode_config, ...patch };
    latestConfigRef.current = {
      ...latestConfigRef.current,
      barcode_config: nextBarcode,
    };
    setBarcodeConfig(nextBarcode);
    scheduleAutoSave(false);
  };

  const scanPrinters = async () => {
    setIsScanning(true);
    setPrinterStatus('unknown');
    try {
      const response = await client.get('/hardware/scan-printers');
      if (response.data && response.data.ports) {
        setDetectedPorts(response.data.ports);
        showNotification('success', 'Puertos de hardware analizados');
      } else {
        setDetectedPorts(['USB001', 'COM3', '/dev/usb/lp0']);
      }
    } catch (e) {
      setDetectedPorts(['USB001', 'COM3']);
      showNotification('error', 'Mostrando puertos por defecto');
    } finally {
      setIsScanning(false);
    }
  };

  const handleTestPrint = async () => {
    flushPendingSave();
    if (!printerConfig.interface) return showNotification('error', 'Falta especificar la interfaz.');
    setIsTestingPrint(true);
    setPrinterStatus('unknown');
    try {
      await client.post('/hardware/print-test', printerConfig);
      showNotification('success', 'Ticket de prueba impreso en miniprinter');
      setPrinterStatus('online');
    } catch (e) {
      showNotification('error', 'La impresora no respondió');
      setPrinterStatus('offline');
    } finally {
      setIsTestingPrint(false);
    }
  };

  if (fetching) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center">
        <motion.div
          animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
          className="w-24 h-24 bg-white dark:bg-gray-800 rounded-[2rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-700 lya:border-lya-border/40"
        >
          <Printer size={40} className="text-emerald-500 lya:text-lya-primary" />
        </motion.div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight text-center">
          Cargando Hardware
        </h2>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2 text-center">
          <Loader2 size={16} className="animate-spin text-emerald-500 lya:text-lya-primary" /> Sincronizando periféricos...
        </p>
      </div>
    );
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`flex flex-col w-full ${globalScroll ? 'space-y-6' : 'h-full overflow-hidden'}`}
    >
      <div
        className={`shrink-0 bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] p-5 sm:p-6 shadow-sm border border-gray-100 dark:border-gray-700 lya:border-lya-border/30 flex flex-col sm:flex-row items-center sm:items-center justify-between gap-4 ${
          globalScroll ? '' : 'mb-6 z-10'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 flex-1 min-w-0">
          <div className="bg-gray-900 dark:bg-gray-700 lya:bg-lya-primary p-4 rounded-[1.5rem] text-white shadow-lg shrink-0">
            <Printer size={32} />
          </div>
          <div className="text-center sm:text-left">
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight leading-none">
              Administración de Hardware
            </h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-2 text-justify sm:text-left">
              Configuración de impresoras térmicas, lectores de código de barras y periféricos locales para el sistema <strong>𝓛𝔂𝓪</strong>.
            </p>
          </div>
        </div>

        {/* 🔥 INDICADOR DISCRETO DE GUARDADO AUTOMÁTICO */}
        <div className="shrink-0">
          <AnimatePresence mode="wait">
            {saveStatus === 'saving' && (
              <motion.div
                key="saving"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-blue-50 dark:bg-blue-900/20 lya:bg-lya-primary/10 text-blue-600 dark:text-blue-400 lya:text-lya-primary border border-blue-200/70 dark:border-blue-800/40 lya:border-lya-primary/30 text-[11px] font-black uppercase tracking-wider"
              >
                <Loader2 size={13} className="animate-spin shrink-0" />
                <span>Guardando...</span>
              </motion.div>
            )}
            {saveStatus === 'saved' && (
              <motion.div
                key="saved"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-50 dark:bg-emerald-900/20 lya:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/40 lya:border-emerald-500/20 text-[11px] font-black uppercase tracking-wider"
              >
                <Check size={13} strokeWidth={3} className="shrink-0" />
                <span>Guardado</span>
              </motion.div>
            )}
            {saveStatus === 'error' && (
              <motion.div
                key="error"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-800/40 text-[11px] font-black uppercase tracking-wider"
              >
                <AlertCircle size={13} className="shrink-0" />
                <span>Error al guardar</span>
              </motion.div>
            )}
            {saveStatus === 'idle' && (
              <motion.div
                key="idle"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg text-gray-500 dark:text-gray-400 lya:text-lya-text/60 border border-gray-200/70 dark:border-gray-700 lya:border-lya-border/40 text-[11px] font-bold"
              >
                <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>Guardado automático</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div
        className={`flex-1 w-full relative flex flex-col ${
          globalScroll ? 'space-y-6' : 'overflow-y-auto custom-scrollbar pr-1 sm:pr-2 pb-4 space-y-6'
        }`}
      >
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 flex-1">
          {/* SECCIÓN IMPRESORA */}
          <section className="bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] p-8 shadow-xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 flex flex-col h-full">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-50 dark:border-gray-700 lya:border-lya-border/20">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-900/10 dark:bg-white/10 lya:bg-lya-primary/10 flex items-center justify-center text-gray-900 dark:text-white lya:text-lya-primary shrink-0">
                  <Printer size={24} />
                </div>
                <h2 className="font-bold text-xl text-gray-900 dark:text-white lya:text-lya-text">Impresora Térmica</h2>
              </div>
              <div className="flex items-center shrink-0">
                {printerConfig.enabled && printerStatus === 'online' && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 text-emerald-600 rounded-xl text-[10px] uppercase font-black tracking-wider border border-emerald-500/20">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div> Conectada
                  </div>
                )}
                {printerConfig.enabled && printerStatus === 'offline' && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 text-red-600 rounded-xl text-[10px] uppercase font-black tracking-wider border border-red-500/20">
                    <div className="w-2 h-2 rounded-full bg-red-500"></div> Desconectada
                  </div>
                )}
                {printerConfig.enabled && printerStatus === 'unknown' && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-500/10 text-gray-500 rounded-xl text-[10px] uppercase font-black tracking-wider border border-gray-500/20">
                    <AlertCircle size={12} /> Sin verificar
                  </div>
                )}
              </div>
            </div>

            {/* 🔥 TOGGLE NEO-BENTO PARA ENCENDER/APAGAR IMPRESORA */}
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => updatePrinterConfig({ enabled: !printerConfig.enabled })}
              className={`w-full flex items-center justify-between px-6 py-5 rounded-3xl border transition-all duration-300 outline-none ${
                printerConfig.enabled
                  ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-400 lya:bg-lya-primary/10 lya:border-lya-primary/30 lya:text-lya-primary shadow-sm'
                  : 'bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 lya:bg-lya-bg lya:border-lya-border/40'
              }`}
            >
              <div className="flex items-center gap-4">
                <div
                  className={`p-2 rounded-full ${
                    printerConfig.enabled
                      ? 'bg-emerald-200/50 dark:bg-emerald-800/50 lya:bg-lya-primary/20'
                      : 'bg-gray-200 dark:bg-gray-800'
                  }`}
                >
                  {printerConfig.enabled ? <Power size={20} /> : <PowerOff size={20} />}
                </div>
                <div className="flex flex-col text-left">
                  <span className="text-base font-black">Activar Impresora</span>
                  <span className="text-xs font-medium opacity-80">Habilita la impresión de tickets</span>
                </div>
              </div>
              <div
                className={`w-14 h-8 rounded-full flex items-center p-1 transition-colors duration-300 ${
                  printerConfig.enabled ? 'bg-emerald-500 lya:bg-lya-primary' : 'bg-gray-300 dark:bg-gray-600'
                }`}
              >
                <motion.div
                  layout
                  className="w-6 h-6 rounded-full bg-white shadow-md"
                  animate={{ x: printerConfig.enabled ? 24 : 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              </div>
            </motion.button>

            {/* 🔥 CONTENEDOR ANIMADO */}
            <AnimatePresence>
              {printerConfig.enabled && (
                <motion.div
                  initial={{ opacity: 0, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, height: 'auto', marginTop: 24 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="space-y-6 overflow-hidden"
                >
                  <div>
                    <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-2">
                      Medio de Conexión
                    </label>
                    <div className="flex bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl p-1.5 border border-gray-100 dark:border-gray-700/50 lya:border-lya-border/40">
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          updatePrinterConfig({ type: 'usb' });
                          setPrinterStatus('unknown');
                        }}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold rounded-[1rem] transition-all outline-none ${
                          printerConfig.type === 'usb'
                            ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-primary shadow-sm border border-gray-200 dark:border-gray-700 lya:border-lya-border/40'
                            : 'text-gray-500 dark:text-gray-400 md:hover:text-gray-700 dark:md:hover:text-gray-200'
                        }`}
                      >
                        <Usb size={18} /> Cable USB
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          updatePrinterConfig({ type: 'network' });
                          setPrinterStatus('unknown');
                        }}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold rounded-[1rem] transition-all outline-none ${
                          printerConfig.type === 'network'
                            ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-primary shadow-sm border border-gray-200 dark:border-gray-700 lya:border-lya-border/40'
                            : 'text-gray-500 dark:text-gray-400 md:hover:text-gray-700 dark:md:hover:text-gray-200'
                        }`}
                      >
                        <Wifi size={18} /> Red / LAN
                      </motion.button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-2">
                      {printerConfig.type === 'network' ? 'Dirección IP de la Impresora' : 'Puerto USB Detectado'}
                    </label>
                    <div className="flex gap-2">
                      {printerConfig.type === 'usb' && detectedPorts.length > 0 ? (
                        <CustomSelectDropdown
                          value={printerConfig.interface}
                          onChange={(val) => {
                            updatePrinterConfig({ interface: val });
                            setPrinterStatus('unknown');
                          }}
                          options={portOptions}
                          placeholder="Seleccionar puerto..."
                          className="flex-1"
                        />
                      ) : (
                        <input
                          type="text"
                          value={printerConfig.interface}
                          onChange={(e) => {
                            updatePrinterConfig({ interface: e.target.value }, { debounce: true });
                            setPrinterStatus('unknown');
                          }}
                          onBlur={flushPendingSave}
                          placeholder={printerConfig.type === 'network' ? 'Ej. 192.168.1.100' : 'Ingresa puerto o escanea'}
                          className="flex-1 px-5 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 focus:ring-2 focus:ring-emerald-500 lya:focus:ring-lya-primary outline-none transition-all dark:text-white lya:text-lya-text text-sm font-mono"
                        />
                      )}
                      {printerConfig.type === 'usb' && (
                        <motion.button
                          whileTap={!isScanning ? { scale: 0.95 } : {}}
                          onClick={scanPrinters}
                          disabled={isScanning}
                          title="Escanear Puertos"
                          className="px-5 bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-700 dark:md:hover:bg-gray-600 lya:bg-lya-primary/10 lya:md:hover:bg-lya-primary/20 lya:text-lya-primary rounded-2xl font-bold flex items-center justify-center transition-all disabled:opacity-50 disabled:cursor-not-allowed border border-transparent lya:border-lya-primary/20 outline-none"
                        >
                          {isScanning ? (
                            <Loader2 className="animate-spin text-gray-500 lya:text-lya-primary" size={24} />
                          ) : (
                            <RefreshCw size={24} className="text-gray-600 dark:text-gray-300 lya:text-lya-primary" />
                          )}
                        </motion.button>
                      )}
                    </div>
                  </div>

                  <div className="pt-2">
                    <motion.button
                      whileTap={!isTestingPrint && printerConfig.interface ? { scale: 0.95 } : {}}
                      onClick={handleTestPrint}
                      disabled={isTestingPrint || !printerConfig.interface}
                      className="w-full py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg text-gray-700 dark:text-gray-300 lya:text-lya-text font-bold rounded-2xl md:hover:bg-gray-100 dark:md:hover:bg-gray-700 transition-all flex items-center justify-center gap-2 text-sm border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 disabled:opacity-50 disabled:cursor-not-allowed outline-none"
                    >
                      {isTestingPrint ? (
                        <>
                          <Loader2 className="animate-spin" size={18} /> Enviando impresión...
                        </>
                      ) : (
                        <>
                          <Printer size={18} /> Realizar Prueba de Conexión
                        </>
                      )}
                    </motion.button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* SECCIÓN LECTOR DE BARRAS */}
          <section className="bg-white dark:bg-gray-800 lya:bg-lya-surface rounded-[2.5rem] p-8 shadow-xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 flex flex-col h-full">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-50 dark:border-gray-700 lya:border-lya-border/20">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                  <Barcode size={24} />
                </div>
                <h2 className="font-bold text-xl text-gray-900 dark:text-white lya:text-lya-text">Lector de Códigos</h2>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 text-blue-600 rounded-xl text-[10px] uppercase font-black tracking-wider border border-blue-500/20 shrink-0">
                <Keyboard size={12} /> Plug & Play
              </div>
            </div>

            <p className="text-sm text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mb-6 flex-1 text-justify">
              Los lectores láser estándar emulan la escritura de un teclado. Configura su comportamiento al escanear productos físicos en la pantalla de ventas.
            </p>

            <div className="space-y-6">
              <div>
                <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60 block ml-2 mb-2">
                  Comportamiento en POS
                </label>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => updateBarcodeConfig({ autoAdd: !barcodeConfig.autoAdd })}
                  className={`w-full flex items-center justify-between px-6 py-4 rounded-2xl border transition-all outline-none ${
                    barcodeConfig.autoAdd
                      ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-400 lya:bg-lya-primary/10 lya:border-lya-primary/30 lya:text-lya-primary'
                      : 'bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 lya:bg-lya-bg lya:border-lya-border/40'
                  }`}
                >
                  <span className="text-sm font-bold">Añadir al carrito automáticamente</span>
                  <div
                    className={`w-12 h-7 rounded-full flex items-center p-1 transition-colors duration-300 ${
                      barcodeConfig.autoAdd ? 'bg-blue-500 lya:bg-lya-primary' : 'bg-gray-300 dark:bg-gray-600'
                    }`}
                  >
                    <motion.div
                      layout
                      className="w-5 h-5 rounded-full bg-white shadow-sm"
                      animate={{ x: barcodeConfig.autoAdd ? 20 : 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    />
                  </div>
                </motion.button>
              </div>

              <div>
                <div className="flex items-center justify-between ml-2 mr-1 mb-2">
                  <label className="text-[11px] font-black uppercase text-gray-400 dark:text-gray-500 lya:text-lya-text/60">
                    Área de Prueba del Lector
                  </label>
                  <span className="text-[10px] font-bold text-blue-500 dark:text-blue-400 lya:text-lya-primary">
                    Escanea directo o aquí abajo
                  </span>
                </div>

                <input
                  type="text"
                  value={testInputValue}
                  onChange={(e) => setTestInputValue(e.target.value)}
                  onKeyDown={handleTestInputKeyDown}
                  placeholder="Escanea sin hacer clic o escribe aquí y presiona Enter..."
                  className="w-full px-5 py-4 bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg rounded-2xl border border-gray-100 dark:border-gray-700 lya:border-lya-border/40 focus:ring-2 focus:ring-blue-500 lya:focus:ring-lya-primary outline-none transition-all dark:text-white lya:text-lya-text text-sm font-mono"
                />

                <AnimatePresence mode="wait">
                  {scanResult && (
                    <motion.div
                      key={`${scanResult.code}-${scanResult.at}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                      className="mt-3 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 lya:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800/40 lya:border-emerald-500/25 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 size={14} /> Lectura válida con Enter
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-gray-900/60 text-[10px] font-black uppercase text-gray-600 dark:text-gray-300">
                            {scanResult.source === 'global' ? 'Hook global' : 'Campo de texto'} · {scanResult.at}
                          </span>
                        </div>
                        <p className="font-mono text-base font-black text-gray-900 dark:text-white lya:text-lya-text break-all">
                          {scanResult.code}
                        </p>
                        {scanResult.normalizedDash && (
                          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 mt-1">
                            Teclado US detectado: llegó como <span className="font-mono font-bold">{scanResult.rawCode}</span> y se corrigió automáticamente.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setScanResult(null)}
                        title="Limpiar prueba"
                        className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors shrink-0"
                      >
                        <X size={16} />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </section>
        </div>
      </div>
    </motion.div>
  );
};