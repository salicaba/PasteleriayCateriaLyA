// src/modules/cafeteria/views/QrControlPage.jsx
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  QrCode, Trash2, Smartphone, 
  Link as LinkIcon, LayoutGrid, ShoppingBag, Plus, X, Loader2, ScanLine,
  AlertCircle, Power, PowerOff, CheckSquare, Square, Download, Eye, Copy, Check, Info
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useQrController } from '../controllers/useQrController';
import { ToastNotification } from './components/ToastNotification';
import html2pdf from 'html2pdf.js';

import client from '../../../api/client';
import { socket } from '../../../api/socket';

export const QrControlPage = () => {
  const { 
    mesas, isLoading, isAdding, removingId, toast,
    zonas, zonaActiva, setZonaActiva, 
    addMesa, removeMesa,
    isQrActive, isTogglingQr, toggleQrService 
  } = useQrController();

  const [previewMesa, setPreviewMesa] = useState(null);
  const [mesaToDelete, setMesaToDelete] = useState(null); 
  const [showToggleModal, setShowToggleModal] = useState(false); 
  
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [selectedToPrint, setSelectedToPrint] = useState([]);
  const [isPrinting, setIsPrinting] = useState(false);

  const [localToast, setLocalToast] = useState({ message: '', type: '' });
  const [disabledQrs, setDisabledQrs] = useState([]);
  const [isTogglingLocal, setIsTogglingLocal] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const copyTimeoutRef = useRef(null);

  const showLocalToast = (message, type = 'success') => {
    setLocalToast({ message, type });
    setTimeout(() => setLocalToast({ message: '', type: '' }), 4000);
  };

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await client.get('/settings');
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
      if (updates && updates.disabled_qrs !== undefined) {
        const parsed = typeof updates.disabled_qrs === 'string' ? JSON.parse(updates.disabled_qrs) : updates.disabled_qrs;
        setDisabledQrs(Array.isArray(parsed) ? parsed : []);
      }
    };

    socket.on('config:update', handleConfigUpdate);
    return () => socket.off('config:update', handleConfigUpdate);
  }, []);

  // 🔥 Mantiene sincronizados los modales/selección si otro equipo agrega, elimina o renumera una mesa
  useEffect(() => {
    setPreviewMesa((prev) => {
      if (!prev || prev.isLlevar || prev.isMenu) return prev;
      return mesas.find((m) => m.id === prev.id) || null;
    });

    setMesaToDelete((prev) => {
      if (!prev) return prev;
      return mesas.find((m) => m.id === prev.id) || null;
    });

    setSelectedToPrint((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(['menu', 'llevar', ...mesas.map((m) => m.id)]);
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [mesas]);

  const toggleGranularQr = async (identifier) => {
    setIsTogglingLocal(identifier);
    try {
      const isCurrentlyDisabled = disabledQrs.includes(identifier);
      let newDisabledList;
      
      if (isCurrentlyDisabled) {
        newDisabledList = disabledQrs.filter(id => id !== identifier);
      } else {
        newDisabledList = [...disabledQrs, identifier];
      }
      
      await client.put('/settings', { disabled_qrs: newDisabledList });
      setDisabledQrs(newDisabledList);
      
      const isMesa = identifier.startsWith('mesa-');
      const nombreServicio = isMesa ? `Mesa ${identifier.split('-')[1]}` : 'Mostrador';
      
      showLocalToast(
        isCurrentlyDisabled 
          ? `Servicio reactivado en ${nombreServicio}` 
          : `Servicio suspendido en ${nombreServicio}`, 
        'success'
      );
    } catch (error) {
      showLocalToast('Error de conexión al modificar el estado', 'error');
    } finally {
      setIsTogglingLocal(null);
    }
  };

  const isPageLoading = (isLoading && mesas.length === 0) || !zonas;
  const baseUrl = import.meta.env.VITE_CLIENT_URL || window.location.origin;
  const displayBaseUrl = baseUrl.replace(/^https?:\/\//, '');

  const handleCopyLink = async (id, url, label) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showLocalToast(`Enlace de ${label} copiado`, 'success');
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      showLocalToast('No se pudo copiar el enlace', 'error');
    }
  };

  const handleOpenPrintModal = () => {
    setSelectedToPrint(['menu', 'llevar', ...mesas.map(m => m.id)]);
    setShowPrintModal(true);
  };

  const togglePrintSelection = (id) => {
    if (selectedToPrint.includes(id)) {
      setSelectedToPrint(prev => prev.filter(item => item !== id));
    } else {
      setSelectedToPrint(prev => [...prev, id]);
    }
  };

  const toggleAllPrintSelection = () => {
    if (selectedToPrint.length === mesas.length + 2) {
      setSelectedToPrint([]); 
    } else {
      setSelectedToPrint(['menu', 'llevar', ...mesas.map(m => m.id)]); 
    }
  };

  const executeDownloadPDF = async () => {
    if (isPrinting || selectedToPrint.length === 0) return;
    setIsPrinting(true);
    
    try {
      await new Promise(resolve => setTimeout(resolve, 300));

      const element = document.getElementById('pdf-qr-container');
      const opt = {
        margin:       10,
        filename:     'Control_QRs_Lya.pdf',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak:    { mode: ['css', 'legacy'] }
      };

      await html2pdf().set(opt).from(element).save();
      
      setShowPrintModal(false);
      showLocalToast('PDF generado y descargado exitosamente', 'success');
    } catch (error) {
      showLocalToast('Error al generar el PDF', 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  const activeMessage = localToast.message || (toast?.show ? toast.message : '');
  const activeType = localToast.message ? localToast.type : (toast?.show ? toast.type : '');

  if (isPageLoading) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center overflow-hidden bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg transition-colors duration-300">
        <motion.div
          animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          className="w-24 h-24 bg-white dark:bg-gray-900 rounded-[2rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40"
        >
          <ScanLine size={40} className="text-orange-500 lya:text-lya-primary" />
        </motion.div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight text-center">
          Cargando Control QR
        </h2>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2 justify-center">
          <Loader2 size={16} className="animate-spin text-orange-500 lya:text-lya-primary" /> Sincronizando accesos...
        </p>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="h-full w-full flex-1 flex flex-col bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 transition-colors duration-300 overflow-hidden relative"
    >
      <ToastNotification message={activeMessage} type={activeType} />

      <div style={{ height: 0, overflow: 'hidden' }}>
        <div id="pdf-qr-container" style={{ width: '700px', backgroundColor: '#ffffff', boxSizing: 'border-box', margin: '0 auto' }}>
          {(() => {
            const itemsToPrint = [];
            if (selectedToPrint.includes('menu')) {
              itemsToPrint.push({ type: 'menu', id: 'menu' });
            }
            if (selectedToPrint.includes('llevar')) {
              itemsToPrint.push({ type: 'llevar', id: 'llevar' });
            }
            mesas.filter(m => selectedToPrint.includes(m.id)).forEach(mesa => {
              itemsToPrint.push({ type: 'mesa', data: mesa, id: mesa.id });
            });

            const pages = [];
            for (let i = 0; i < itemsToPrint.length; i += 4) {
              pages.push(itemsToPrint.slice(i, i + 4));
            }

            return pages.map((pageItems, pageIndex) => (
              <React.Fragment key={`page-${pageIndex}`}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '30px', justifyContent: 'flex-start', padding: '30px', backgroundColor: '#ffffff' }}>
                  
                  {pageItems.map((item) => {
                    if (item.type === 'menu') {
                      return (
                        <div key="menu" style={{ width: 'calc(50% - 15px)', border: '2px dashed #9ca3af', padding: '30px', borderRadius: '20px', textAlign: 'center', backgroundColor: '#ffffff', boxSizing: 'border-box' }}>
                          <h2 style={{ fontSize: '28px', fontWeight: '900', margin: '0 0 5px 0', color: '#000', fontFamily: 'sans-serif' }}>Menú</h2>
                          <p style={{ fontSize: '14px', fontWeight: 'bold', color: '#4b5563', fontStyle: 'italic', margin: '0 0 20px 0' }}>"Escanea para ver nuestro menú"</p>
                          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
                              <QRCodeSVG value={`${baseUrl}/menu`} size={160} level="Q" bgColor="#ffffff" fgColor="#000000" />
                          </div>
                          <p style={{ fontSize: '12px', fontWeight: '900', letterSpacing: '1px', margin: 0, color: '#000' }}>{displayBaseUrl}/menu</p>
                        </div>
                      );
                    } else if (item.type === 'llevar') {
                      return (
                        <div key="llevar" style={{ width: 'calc(50% - 15px)', border: '2px dashed #9ca3af', padding: '30px', borderRadius: '20px', textAlign: 'center', backgroundColor: '#ffffff', boxSizing: 'border-box' }}>
                          <h2 style={{ fontSize: '28px', fontWeight: '900', margin: '0 0 5px 0', color: '#000', fontFamily: 'sans-serif' }}>Mostrador</h2>
                          <p style={{ fontSize: '14px', fontWeight: 'bold', color: '#4b5563', fontStyle: 'italic', margin: '0 0 20px 0' }}>"Ordena sin filas"</p>
                          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
                              <QRCodeSVG value={`${baseUrl}/llevar?qr=true`} size={160} level="Q" bgColor="#ffffff" fgColor="#000000" />
                          </div>
                          <p style={{ fontSize: '12px', fontWeight: '900', letterSpacing: '1px', margin: 0, color: '#000' }}>{displayBaseUrl}/llevar</p>
                        </div>
                      );
                    } else {
                      const mesa = item.data;
                      return (
                        <div key={mesa.id} style={{ width: 'calc(50% - 15px)', border: '2px dashed #9ca3af', padding: '30px', borderRadius: '20px', textAlign: 'center', backgroundColor: '#ffffff', boxSizing: 'border-box' }}>
                          <h2 style={{ fontSize: '28px', fontWeight: '900', margin: '0 0 5px 0', color: '#000', fontFamily: 'sans-serif' }}>Mesa {mesa.number}</h2>
                          <p style={{ fontSize: '14px', fontWeight: 'bold', color: '#4b5563', fontStyle: 'italic', margin: '0 0 20px 0' }}>"Escanea para ordenar"</p>
                          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
                              <QRCodeSVG value={`${baseUrl}/m/${mesa.number}?qr=true`} size={160} level="Q" bgColor="#ffffff" fgColor="#000000" />
                          </div>
                          <p style={{ fontSize: '12px', fontWeight: '900', letterSpacing: '1px', margin: 0, color: '#000' }}>{displayBaseUrl}/m/{mesa.number}</p>
                        </div>
                      );
                    }
                  })}

                </div>
                
                {pageIndex < pages.length - 1 && (
                  <div className="html2pdf__page-break"></div>
                )}
              </React.Fragment>
            ));
          })()}
        </div>
      </div>

      <header className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-6 bg-white dark:bg-gray-900 lya:bg-lya-surface p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0 z-10 relative transition-colors">
        <div className="flex items-center space-x-4">
          <div className="bg-orange-500 dark:bg-orange-600 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md shadow-orange-500/20 dark:shadow-orange-900/30 lya:shadow-lya-primary/20">
            <ScanLine size={28} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight truncate">
              Control QR
            </h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
              Maestro de mesas y accesos remotos
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto mt-2 xl:mt-0">
          <motion.button 
            whileTap={{ scale: 0.95 }}
            onClick={handleOpenPrintModal}
            className="flex flex-1 md:flex-none justify-center items-center gap-2 px-5 py-3.5 rounded-[2rem] font-bold transition-all shadow-sm border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 md:hover:shadow-md bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-800 dark:text-white lya:text-lya-text select-none touch-manipulation outline-none"
          >
            <Download size={18} className="text-gray-600 dark:text-gray-300 lya:text-lya-text pointer-events-none" />
            <span className="tracking-wide text-sm pointer-events-none whitespace-nowrap">Guardar PDF</span>
          </motion.button>

          <motion.button 
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowToggleModal(true)}
            className={`flex flex-1 md:flex-none justify-center items-center gap-2 px-5 py-3.5 rounded-[2rem] font-bold transition-all shadow-sm border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 md:hover:shadow-md select-none touch-manipulation outline-none ${
              isQrActive 
                ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-800 dark:text-white lya:text-lya-text' 
                : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800/30'
            }`}
          >
            <div className="relative flex items-center justify-center pointer-events-none mr-1">
              <div className={`w-3 h-3 rounded-full ${isQrActive ? 'bg-green-500 dark:bg-green-400 lya:bg-lya-secondary' : 'bg-red-500'}`}></div>
              {isQrActive && <div className="absolute inset-0 w-3 h-3 rounded-full bg-green-500 lya:bg-lya-secondary animate-ping opacity-75"></div>}
            </div>
            <span className="tracking-wide text-sm pointer-events-none whitespace-nowrap">{isQrActive ? 'Sistema Activo' : 'Sistema Apagado'}</span>
            {isQrActive ? <Power size={18} className="opacity-50 pointer-events-none" /> : <PowerOff size={18} className="opacity-50 pointer-events-none" />}
          </motion.button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 shrink-0 z-10">
        <div className="flex gap-2 bg-gray-200/50 dark:bg-gray-800/80 lya:bg-lya-border/20 p-1.5 rounded-[1.25rem] overflow-x-auto shadow-inner border border-gray-200 dark:border-gray-700 lya:border-lya-border/30 custom-scrollbar w-full md:w-auto">
          {zonas.map(zona => {
            const displayLabel = zona.id === 'salon' ? 'Mesas' : 'Público';
            return (
              <motion.button
                key={zona.id}
                whileTap={{ scale: 0.95 }}
                onClick={() => setZonaActiva(zona.id)}
                className={`flex flex-1 md:flex-none justify-center items-center gap-2 px-6 py-3 rounded-xl font-bold transition-all whitespace-nowrap select-none outline-none ${
                  zonaActiva === zona.id 
                    ? 'bg-white dark:bg-gray-700 lya:bg-lya-surface text-orange-600 dark:text-orange-400 lya:text-lya-primary shadow-sm border border-gray-100 dark:border-gray-600 lya:border-lya-primary/30' 
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:text-gray-700 dark:md:hover:text-gray-200 lya:hover:text-lya-text border border-transparent'
                }`}
              >
                {zona.id === 'salon' ? <LayoutGrid size={18} className="pointer-events-none" /> : <ShoppingBag size={18} className="pointer-events-none" />}
                <span className="pointer-events-none">{displayLabel}</span>
              </motion.button>
            )
          })}
        </div>

        {zonaActiva === 'salon' && (
          <motion.button 
            whileTap={!isAdding ? { scale: 0.95 } : {}}
            onClick={addMesa}
            disabled={isAdding}
            className="flex items-center justify-center w-full md:w-auto gap-2 bg-orange-500 md:hover:bg-orange-600 dark:bg-orange-600 dark:md:hover:bg-orange-500 lya:bg-lya-primary lya:hover:bg-lya-primary/90 text-white lya:text-lya-surface px-6 py-3.5 rounded-2xl font-black transition-all shadow-lg shadow-orange-500/30 dark:shadow-orange-900/30 lya:shadow-lya-primary/30 disabled:opacity-70 disabled:cursor-not-allowed disabled:shadow-none select-none outline-none"
          >
            {isAdding ? <Loader2 size={20} className="animate-spin pointer-events-none" /> : <Plus size={20} className="pointer-events-none" />}
            <span className="pointer-events-none">{isAdding ? 'Procesando...' : 'Agregar Mesa'}</span>
          </motion.button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pr-2 pb-24 relative">
        <AnimatePresence mode='wait'>
          {zonaActiva === 'salon' ? (
            <motion.div 
              key="salon" 
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.2, ease: "easeOut" }}
              className="space-y-6"
            >
              {/* CINTILLO INFORMATIVO DE MESAS */}
              <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 rounded-2xl px-5 py-4 shadow-sm flex items-start sm:items-center gap-3.5 transition-colors">
                <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-900/20 lya:bg-lya-secondary/10 border border-orange-100 dark:border-orange-800/40 lya:border-lya-secondary/20 text-orange-500 dark:text-orange-400 lya:text-lya-secondary shrink-0">
                  <Info size={18} />
                </div>
                <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 leading-relaxed text-justify sm:text-left">
                  <span className="font-black text-gray-800 dark:text-gray-200 lya:text-lya-text">QRs para consumo en local:</span> al escanearlos, los clientes entran directo a ordenar vinculados a su número de mesa. Puedes pausar o reactivar mesas individuales sin afectar al resto.
                </p>
              </div>

              <div className="relative grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-6 items-start auto-rows-max">
                <AnimatePresence initial={false} mode='popLayout'>
                  {mesas.map((mesa) => {
                    const identifier = `mesa-${mesa.number}`;
                    const isLocallyDisabled = disabledQrs.includes(identifier);
                    const isThisMesaActive = isQrActive && !isLocallyDisabled;

                    return (
                      <motion.div 
                        key={mesa.id}
                        layout="position"
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{
                          duration: 0.2,
                          ease: "easeOut",
                          layout: { duration: 0.22, ease: "easeOut" }
                        }}
                        className={`w-full max-w-[320px] mx-auto md:mx-0 border-2 p-6 rounded-[2rem] shadow-sm relative overflow-hidden flex flex-col transition-[background-color,border-color,box-shadow] duration-200 md:hover:shadow-md ${
                          !isThisMesaActive 
                            ? 'bg-gray-50/80 dark:bg-gray-900/50 lya:bg-lya-bg/50 border-red-200 dark:border-red-900/30' 
                            : 'bg-white dark:bg-gray-900 lya:bg-lya-surface border-gray-100 dark:border-gray-800 lya:border-lya-border/30 md:hover:border-gray-200 dark:md:hover:border-gray-700 lya:hover:border-lya-border/50'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-6 relative z-10">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`p-3 rounded-2xl border shadow-sm shrink-0 ${!isThisMesaActive ? 'bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800/30' : 'bg-orange-50 dark:bg-orange-900/20 lya:bg-lya-secondary/10 border-orange-100 dark:border-orange-800/50 lya:border-lya-secondary/20'}`}>
                              <Smartphone className={`w-6 h-6 ${!isThisMesaActive ? 'text-red-500' : 'text-orange-600 dark:text-orange-400 lya:text-lya-secondary'}`} />
                            </div>
                            <div className="min-w-0">
                              <h3 className={`text-xl font-black tracking-tight leading-tight truncate ${!isThisMesaActive ? 'text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white lya:text-lya-text'}`}>
                                Mesa {mesa.number}
                              </h3>
                              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-500 lya:text-lya-text/50 truncate mt-0.5">
                                Pedidos en mesa
                              </p>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-1 shrink-0">
                            <motion.button
                              whileTap={{ scale: 0.9 }}
                              onClick={() => toggleGranularQr(identifier)}
                              disabled={isTogglingLocal === identifier || !isQrActive}
                              title={!isQrActive ? 'Sistema Global Apagado' : (isLocallyDisabled ? 'Reactivar Mesa' : 'Suspender Mesa')}
                              className={`p-2.5 rounded-xl transition-colors outline-none select-none ${
                                !isQrActive 
                                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed opacity-50' 
                                  : isLocallyDisabled
                                    ? 'bg-red-50 dark:bg-red-900/20 text-red-500 md:hover:bg-red-100 dark:md:hover:bg-red-900/40'
                                    : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 md:hover:bg-emerald-100 dark:md:hover:bg-emerald-900/40 lya:bg-lya-secondary/10 lya:text-lya-secondary'
                              }`}
                            >
                              {isTogglingLocal === identifier ? (
                                <Loader2 size={18} className="animate-spin pointer-events-none"/>
                              ) : (
                                isLocallyDisabled ? <PowerOff size={18} className="pointer-events-none"/> : <Power size={18} className="pointer-events-none"/>
                              )}
                            </motion.button>

                            <motion.button 
                              whileTap={{ scale: 0.9 }}
                              onClick={() => setMesaToDelete(mesa)}
                              disabled={removingId === mesa.id}
                              className="p-2.5 text-gray-400 md:hover:text-red-500 md:hover:bg-red-50 dark:md:hover:bg-red-500/10 lya:text-lya-text/40 lya:hover:text-red-500 lya:hover:bg-red-500/10 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed outline-none select-none"
                              title="Eliminar Mesa Definitivamente"
                            >
                              <Trash2 size={18} strokeWidth={2.5} className="pointer-events-none" />
                            </motion.button>
                          </div>
                        </div>
                        
                        <div className="w-full bg-gray-50/50 dark:bg-gray-800/50 lya:bg-lya-bg rounded-3xl flex items-center justify-center py-6 mb-5 border-2 border-dashed border-gray-200 dark:border-gray-700 lya:border-lya-border/40 transition-colors shadow-inner relative overflow-hidden">
                           <QRCodeSVG 
                             value={`${baseUrl}/m/${mesa.number}`} 
                             size={120} 
                             bgColor="transparent" 
                             fgColor={document.documentElement.classList.contains('dark') ? "#ffffff" : "#000000"} 
                             level="Q"
                             className={`drop-shadow-sm transition-all duration-300 ${isThisMesaActive ? 'opacity-90' : 'opacity-10 grayscale blur-[1px]'}`}
                           />
                           
                           {!isThisMesaActive && (
                             <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                               <div className="bg-red-500/90 dark:bg-red-600/90 backdrop-blur-sm text-white text-[11px] font-black tracking-widest uppercase px-4 py-1.5 rounded-full shadow-lg border border-red-400/50 transform -rotate-6">
                                 {isQrActive ? 'Pausada' : 'Sistema Off'}
                               </div>
                             </div>
                           )}
                        </div>
                        
                        <div className={`p-3 pl-3.5 w-full rounded-2xl flex items-center justify-between gap-2 border mb-5 shadow-sm transition-colors ${!isThisMesaActive ? 'bg-gray-100 dark:bg-gray-900 border-gray-200 dark:border-gray-800 opacity-60' : 'bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg border-gray-200 dark:border-gray-700 lya:border-lya-border/30'}`}>
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <LinkIcon className="w-4 h-4 text-gray-500 lya:text-lya-text/50 shrink-0" />
                            <a 
                              href={`${baseUrl}/m/${mesa.number}?qr=true`} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="text-sm text-gray-700 dark:text-gray-300 lya:text-lya-text/80 truncate font-bold tracking-wide md:hover:text-orange-600 dark:md:hover:text-orange-400 lya:md:hover:text-lya-secondary transition-colors outline-none"
                            >
                              {displayBaseUrl}/m/{mesa.number}
                            </a>
                          </div>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => handleCopyLink(mesa.id, `${baseUrl}/m/${mesa.number}`, `Mesa ${mesa.number}`)}
                            title={`Copiar enlace de Mesa ${mesa.number}`}
                            className="p-2 rounded-xl bg-white dark:bg-gray-700 lya:bg-lya-surface border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:text-orange-600 dark:md:hover:text-orange-400 lya:md:hover:text-lya-secondary transition-colors outline-none shrink-0"
                          >
                            {copiedId === mesa.id ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                          </motion.button>
                        </div>
                        
                        <motion.button 
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setPreviewMesa(mesa)}
                          disabled={!isThisMesaActive}
                          className={`w-full mt-auto py-3.5 rounded-2xl text-sm font-black transition-colors flex items-center justify-center gap-2 shadow-lg outline-none select-none ${
                            !isThisMesaActive 
                              ? 'bg-gray-200 dark:bg-gray-800 text-gray-400 shadow-none cursor-not-allowed border-transparent'
                              : 'bg-orange-500 md:hover:bg-orange-600 dark:bg-orange-600 dark:md:hover:bg-orange-500 lya:bg-lya-primary lya:hover:bg-lya-primary/90 text-white lya:text-lya-surface shadow-orange-500/30 border-transparent'
                          }`}
                        >
                          <QrCode size={18} strokeWidth={2.5} className="pointer-events-none" /> 
                          <span className="pointer-events-none">Pantalla Completa</span>
                        </motion.button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {mesas.length === 0 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="col-span-full py-24 flex flex-col items-center justify-center w-full text-gray-400 lya:text-lya-text/50">
                    <div className="bg-gray-100 dark:bg-gray-900 lya:bg-lya-surface p-6 rounded-full mb-5 shadow-inner">
                      <LayoutGrid size={48} className="opacity-30" />
                    </div>
                    <p className="font-black text-xl mb-1 text-gray-600 dark:text-gray-400 lya:text-lya-text/70 text-center">No hay mesas en el sistema</p>
                    <button onClick={addMesa} disabled={isAdding} className="mt-2 text-orange-500 dark:text-orange-400 lya:text-lya-primary font-bold md:hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed outline-none select-none">
                      {isAdding ? 'Agregando...' : 'Crear la primera Mesa'}
                    </button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="llevar" 
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3, ease: "easeOut" }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-4xl mx-auto pt-4 w-full items-stretch"
            >
              {/* TARJETA 1: MOSTRADOR (PARA LLEVAR) */}
              {(() => {
                const isLlevarLocallyDisabled = disabledQrs.includes('llevar');
                const isLlevarActive = isQrActive && !isLlevarLocallyDisabled;

                return (
                  <div className={`border-2 rounded-[2.5rem] p-8 sm:p-10 w-full max-w-[420px] mx-auto shadow-2xl flex flex-col items-center text-center transition-all md:hover:-translate-y-1 relative overflow-hidden ${
                    !isLlevarActive 
                      ? 'bg-gray-50 dark:bg-gray-900 lya:bg-lya-bg/50 border-red-200 dark:border-red-900/30' 
                      : 'bg-white dark:bg-gray-900 lya:bg-lya-surface border-gray-100 dark:border-gray-800 lya:border-lya-border/40 md:hover:shadow-3xl'
                  }`}>
                    
                    <div className="w-full flex justify-end mb-2">
                      <motion.button
                        whileTap={{ scale: 0.9 }}
                        onClick={() => toggleGranularQr('llevar')}
                        disabled={isTogglingLocal === 'llevar' || !isQrActive}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all outline-none select-none border shadow-sm ${
                          !isQrActive 
                            ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 border-transparent cursor-not-allowed opacity-50' 
                            : isLlevarLocallyDisabled
                              ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/30 md:hover:bg-red-100 dark:md:hover:bg-red-900/40'
                              : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/30 md:hover:bg-emerald-100 dark:md:hover:bg-emerald-900/40 lya:bg-lya-secondary/10 lya:text-lya-secondary lya:border-lya-secondary/20'
                        }`}
                      >
                        {isTogglingLocal === 'llevar' ? (
                          <Loader2 size={16} className="animate-spin pointer-events-none"/>
                        ) : (
                          isLlevarLocallyDisabled ? <PowerOff size={16} className="pointer-events-none"/> : <Power size={16} className="pointer-events-none"/>
                        )}
                        <span className="pointer-events-none">{isLlevarLocallyDisabled ? 'Reactivar' : 'Pausar'}</span>
                      </motion.button>
                    </div>

                    <div className={`p-5 rounded-[2rem] mb-6 shadow-sm border transition-colors ${!isLlevarActive ? 'bg-red-50 dark:bg-red-900/10 border-red-100 dark:border-red-900/20' : 'bg-orange-50 dark:bg-orange-900/20 lya:bg-lya-secondary/10 border-orange-100 dark:border-orange-800/50 lya:border-lya-secondary/20'}`}>
                      <Smartphone className={`w-12 h-12 ${!isLlevarActive ? 'text-red-500' : 'text-orange-500 dark:text-orange-400 lya:text-lya-secondary'}`} />
                    </div>
                    
                    <h2 className={`text-3xl font-black mb-2 tracking-tighter w-full ${!isLlevarActive ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-white lya:text-lya-text'}`}>Mostrador</h2>
                    
                    <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 text-sm mb-8 font-medium px-2 text-justify">QR único para que los clientes en fila puedan escanear y crear pedidos para llevar desde sus dispositivos móviles.</p>

                    <div className="w-full bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg rounded-3xl flex items-center justify-center py-8 mb-6 border-2 border-dashed border-gray-200 dark:border-gray-700 lya:border-lya-border/40 shadow-inner relative overflow-hidden">
                       <QRCodeSVG 
                         value={`${baseUrl}/llevar`} 
                         size={160} 
                         bgColor="transparent" 
                         fgColor={document.documentElement.classList.contains('dark') ? "#ffffff" : "#000000"} 
                         level="Q"
                         className={`drop-shadow-sm transition-all duration-300 ${isLlevarActive ? 'opacity-90' : 'opacity-10 grayscale blur-[1px]'}`}
                       />
                       
                       {!isLlevarActive && (
                         <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                           <div className="bg-red-500/90 dark:bg-red-600/90 backdrop-blur-sm text-white text-[12px] font-black tracking-widest uppercase px-5 py-2 rounded-full shadow-lg border border-red-400/50 transform -rotate-6">
                             {isQrActive ? 'Pausado' : 'Sistema Off'}
                           </div>
                         </div>
                       )}
                    </div>

                    <div className={`p-3 pl-3.5 w-full rounded-2xl flex items-center justify-between gap-2 border mb-6 shadow-sm transition-colors ${!isLlevarActive ? 'bg-gray-100 dark:bg-gray-900 border-gray-200 dark:border-gray-800 opacity-60' : 'bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg border-gray-200 dark:border-gray-700 lya:border-lya-border/30'}`}>
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <LinkIcon className="w-4 h-4 text-gray-500 lya:text-lya-text/50 shrink-0" />
                        <a 
                          href={`${baseUrl}/llevar?qr=true`} 
                          target="_blank" 
                          rel="noreferrer" 
                          className="text-sm text-gray-700 dark:text-gray-300 lya:text-lya-text/80 truncate font-bold tracking-wide md:hover:text-orange-600 dark:md:hover:text-orange-400 lya:md:hover:text-lya-secondary transition-colors outline-none"
                        >
                          {displayBaseUrl}/llevar
                        </a>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => handleCopyLink('llevar', `${baseUrl}/llevar`, 'Mostrador')}
                        title="Copiar enlace de Mostrador"
                        className="p-2 rounded-xl bg-white dark:bg-gray-700 lya:bg-lya-surface border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:text-orange-600 dark:md:hover:text-orange-400 lya:md:hover:text-lya-secondary transition-colors outline-none shrink-0"
                      >
                        {copiedId === 'llevar' ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                      </motion.button>
                    </div>

                    <motion.button 
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setPreviewMesa({ isLlevar: true })}
                      disabled={!isLlevarActive}
                      className={`w-full mt-auto py-4 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2 shadow-lg outline-none select-none ${
                        !isLlevarActive 
                          ? 'bg-gray-200 dark:bg-gray-800 text-gray-400 shadow-none cursor-not-allowed'
                          : 'bg-orange-500 md:hover:bg-orange-600 dark:bg-orange-600 dark:md:hover:bg-orange-500 lya:bg-lya-primary lya:hover:bg-lya-primary/90 text-white lya:text-lya-surface shadow-orange-500/30'
                      }`}
                    >
                      <QrCode size={18} strokeWidth={2.5} className="pointer-events-none" /> 
                      <span className="pointer-events-none">Pantalla Completa</span>
                    </motion.button>
                  </div>
                );
              })()}

              {/* TARJETA 2: MENÚ SOLO VISTA (CATÁLOGO PÚBLICO 24/7) */}
              <div className="border-2 rounded-[2.5rem] p-8 sm:p-10 w-full max-w-[420px] mx-auto shadow-2xl flex flex-col items-center text-center transition-all md:hover:-translate-y-1 relative overflow-hidden bg-white dark:bg-gray-900 lya:bg-lya-surface border-gray-100 dark:border-gray-800 lya:border-lya-border/40 md:hover:shadow-3xl">
                <div className="w-full flex justify-end mb-2">
                  <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/30 lya:bg-lya-secondary/10 lya:text-lya-secondary lya:border-lya-secondary/20 shadow-sm">
                    <Eye size={14} />
                    <span>Siempre Visible 24/7</span>
                  </span>
                </div>

                <div className="p-5 rounded-[2rem] mb-6 shadow-sm border transition-colors bg-orange-50 dark:bg-orange-900/20 lya:bg-lya-secondary/10 border-orange-100 dark:border-orange-800/50 lya:border-lya-secondary/20">
                  <Eye className="w-12 h-12 text-orange-500 dark:text-orange-400 lya:text-lya-secondary" />
                </div>

                <h2 className="text-3xl font-black mb-2 tracking-tighter w-full text-gray-900 dark:text-white lya:text-lya-text">
                  Menú Solo Vista
                </h2>

                <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 text-sm mb-8 font-medium px-2 text-justify">
                  QR permanente de catálogo público para consultar productos, precios y promociones sin iniciar sesión ni generar pedidos.
                </p>

                <div className="w-full bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg rounded-3xl flex items-center justify-center py-8 mb-6 border-2 border-dashed border-gray-200 dark:border-gray-700 lya:border-lya-border/40 shadow-inner relative overflow-hidden">
                  <QRCodeSVG
                    value={`${baseUrl}/menu`}
                    size={160}
                    bgColor="transparent"
                    fgColor={document.documentElement.classList.contains('dark') ? "#ffffff" : "#000000"}
                    level="Q"
                    className="drop-shadow-sm opacity-90"
                  />
                </div>

                <div className="p-3 pl-3.5 w-full rounded-2xl flex items-center justify-between gap-2 border mb-6 shadow-sm transition-colors bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg border-gray-200 dark:border-gray-700 lya:border-lya-border/30">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <LinkIcon className="w-4 h-4 text-gray-500 lya:text-lya-text/50 shrink-0" />
                    <a
                      href={`${baseUrl}/menu`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-gray-700 dark:text-gray-300 lya:text-lya-text/80 truncate font-bold tracking-wide md:hover:text-orange-600 dark:md:hover:text-orange-400 lya:md:hover:text-lya-secondary transition-colors outline-none"
                    >
                      {displayBaseUrl}/menu
                    </a>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => handleCopyLink('menu', `${baseUrl}/menu`, 'Menú Solo Vista')}
                    title="Copiar enlace del menú"
                    className="p-2 rounded-xl bg-white dark:bg-gray-700 lya:bg-lya-surface border border-gray-200 dark:border-gray-600 lya:border-lya-border/40 text-gray-600 dark:text-gray-300 lya:text-lya-text md:hover:text-orange-600 dark:md:hover:text-orange-400 lya:md:hover:text-lya-secondary transition-colors outline-none shrink-0"
                  >
                    {copiedId === 'menu' ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                  </motion.button>
                </div>

                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setPreviewMesa({ isMenu: true })}
                  className="w-full mt-auto py-4 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2 shadow-lg outline-none select-none bg-orange-500 md:hover:bg-orange-600 dark:bg-orange-600 dark:md:hover:bg-orange-500 lya:bg-lya-primary lya:hover:bg-lya-primary/90 text-white lya:text-lya-surface shadow-orange-500/30"
                >
                  <QrCode size={18} strokeWidth={2.5} className="pointer-events-none" />
                  <span className="pointer-events-none">Pantalla Completa</span>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* MODAL DE DESCARGA PDF NEO-BENTO */}
      {createPortal(
        <AnimatePresence>
          {showPrintModal && (
            <motion.div 
              key="modal-pdf" 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="fixed inset-0 z-[200] flex items-center justify-center p-4"
            >
              <div 
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isPrinting) setShowPrintModal(false);
                }}
                className="absolute inset-0 bg-gray-900/40 dark:bg-black/60 lya:bg-lya-dark/50 backdrop-blur-sm transition-colors"
              />
              <motion.div 
                initial={{ scale: 0.95, opacity: 0, y: 20 }} 
                animate={{ scale: 1, opacity: 1, y: 0 }} 
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()} 
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface p-6 md:p-8 rounded-[2.5rem] shadow-2xl relative z-10 w-full max-w-[420px] flex flex-col border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 transition-colors max-h-[90vh] transform-gpu antialiased"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="bg-orange-100 dark:bg-orange-900/40 lya:bg-lya-primary/10 p-3 rounded-xl shadow-sm text-orange-600 dark:text-orange-400 lya:text-lya-primary">
                      <Download size={24} />
                    </div>
                    <h3 className="text-xl md:text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight truncate">
                      Descargar QRs
                    </h3>
                  </div>
                  <motion.button 
                    whileTap={{ scale: 0.9 }}
                    onClick={(e) => { e.stopPropagation(); setShowPrintModal(false); }}
                    disabled={isPrinting}
                    className="p-2 text-gray-400 md:hover:text-gray-800 dark:md:hover:text-white bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg rounded-full transition-all disabled:opacity-50"
                  >
                    <X size={20} />
                  </motion.button>
                </div>

                <div className="flex justify-between items-center mb-4 px-2">
                  <span className="text-sm font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                    {selectedToPrint.length} seleccionado(s)
                  </span>
                  <button 
                    onClick={toggleAllPrintSelection}
                    className="text-sm font-black text-orange-500 md:hover:text-orange-600 lya:text-lya-primary transition-colors outline-none"
                  >
                    {selectedToPrint.length === mesas.length + 2 ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-3 mb-6 min-h-[200px]">
                  <motion.div 
                    whileTap={{ scale: 0.98 }}
                    onClick={() => togglePrintSelection('menu')}
                    className={`flex items-center justify-between p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      selectedToPrint.includes('menu')
                        ? 'border-orange-500 bg-orange-50/50 dark:border-orange-500/50 dark:bg-orange-900/10 lya:border-lya-primary/50 lya:bg-lya-primary/5'
                        : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-white dark:bg-gray-800/50 lya:bg-lya-bg'
                    }`}
                  >
                    <span className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">Menú Solo Vista (Catálogo)</span>
                    {selectedToPrint.includes('menu') 
                      ? <CheckSquare className="text-orange-500 lya:text-lya-primary" /> 
                      : <Square className="text-gray-300 dark:text-gray-600 lya:text-lya-border" />}
                  </motion.div>

                  <motion.div 
                    whileTap={{ scale: 0.98 }}
                    onClick={() => togglePrintSelection('llevar')}
                    className={`flex items-center justify-between p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      selectedToPrint.includes('llevar')
                        ? 'border-orange-500 bg-orange-50/50 dark:border-orange-500/50 dark:bg-orange-900/10 lya:border-lya-primary/50 lya:bg-lya-primary/5'
                        : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-white dark:bg-gray-800/50 lya:bg-lya-bg'
                    }`}
                  >
                    <span className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">Mostrador (Para Llevar)</span>
                    {selectedToPrint.includes('llevar') 
                      ? <CheckSquare className="text-orange-500 lya:text-lya-primary" /> 
                      : <Square className="text-gray-300 dark:text-gray-600 lya:text-lya-border" />}
                  </motion.div>

                  {mesas.map(mesa => (
                    <motion.div 
                      key={mesa.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => togglePrintSelection(mesa.id)}
                      className={`flex items-center justify-between p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                        selectedToPrint.includes(mesa.id)
                          ? 'border-orange-500 bg-orange-50/50 dark:border-orange-500/50 dark:bg-orange-900/10 lya:border-lya-primary/50 lya:bg-lya-primary/5'
                          : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-white dark:bg-gray-800/50 lya:bg-lya-bg'
                      }`}
                    >
                      <span className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">Mesa {mesa.number}</span>
                      {selectedToPrint.includes(mesa.id) 
                        ? <CheckSquare className="text-orange-500 lya:text-lya-primary" /> 
                        : <Square className="text-gray-300 dark:text-gray-600 lya:text-lya-border" />}
                    </motion.div>
                  ))}
                </div>
                
                <motion.button 
                  whileTap={!isPrinting && selectedToPrint.length > 0 ? { scale: 0.95 } : {}}
                  onClick={executeDownloadPDF} 
                  disabled={isPrinting || selectedToPrint.length === 0}
                  className="w-full py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 text-white shadow-lg bg-orange-500 md:hover:bg-orange-600 shadow-orange-500/30 lya:bg-lya-primary lya:hover:bg-lya-primary/90 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none outline-none select-none"
                >
                  {isPrinting ? (
                    <>
                      <Loader2 size={18} className="animate-spin pointer-events-none" />
                      <span className="pointer-events-none">Preparando PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download size={18} className="pointer-events-none" />
                      <span className="pointer-events-none">Generar PDF ({selectedToPrint.length})</span>
                    </>
                  )}
                </motion.button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* MODAL DE PANTALLA COMPLETA (PREVIEW) */}
      {createPortal(
        <AnimatePresence>
        {previewMesa && (
          <motion.div
            key="modal-preview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
            onClick={() => setPreviewMesa(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="bg-white dark:bg-gray-900 lya:bg-lya-surface p-10 rounded-[3rem] shadow-2xl relative z-10 w-full max-w-[400px] flex flex-col items-center border-2 border-gray-100 dark:border-gray-800 lya:border-lya-border/30 transition-colors transform-gpu antialiased"
              onClick={e => e.stopPropagation()}
            >
                <motion.button 
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => { e.stopPropagation(); setPreviewMesa(null); }} 
                  className="absolute top-6 right-6 text-gray-400 md:hover:text-gray-800 dark:md:hover:text-white bg-gray-100 dark:bg-gray-800 lya:text-lya-text/40 lya:hover:text-lya-text lya:bg-lya-bg p-3 rounded-full transition-all md:hover:scale-110 outline-none select-none"
                >
                  <X size={20} strokeWidth={2.5} className="pointer-events-none" />
                </motion.button>
                
                <div className="bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 lya:bg-lya-secondary/10 lya:text-lya-secondary px-5 py-2 rounded-full text-[10px] font-black tracking-widest uppercase mb-6 mt-4 border border-orange-200 dark:border-orange-800/50 lya:border-lya-secondary/30 text-center">
                  {previewMesa?.isMenu ? 'Escanear para ver el menú' : 'Escanear para ordenar'}
                </div>
                
                <h2 className="text-4xl font-black text-gray-900 dark:text-white lya:text-lya-text mb-8 tracking-tighter text-center w-full px-2">
                  {previewMesa?.isMenu
                    ? 'Menú'
                    : previewMesa?.isLlevar
                      ? 'Mostrador'
                      : `Mesa ${previewMesa?.number}`}
                </h2>

                <div className="bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg p-8 rounded-[2.5rem] shadow-inner border-2 border-dashed border-gray-200 dark:border-gray-700 lya:border-lya-border/40 mb-8 flex items-center justify-center w-full relative overflow-hidden">
                  <QRCodeSVG 
                     value={
                       previewMesa?.isMenu
                         ? `${baseUrl}/menu`
                         : previewMesa?.isLlevar
                           ? `${baseUrl}/llevar`
                           : `${baseUrl}/m/${previewMesa?.number}`
                     } 
                     size={220} 
                     bgColor="transparent" 
                     fgColor={document.documentElement.classList.contains('dark') ? "#ffffff" : "#000000"} 
                     level="Q"
                     className={`drop-shadow-sm transition-all duration-300 ${
                       previewMesa?.isMenu || (isQrActive && !disabledQrs.includes(previewMesa?.isLlevar ? 'llevar' : `mesa-${previewMesa?.number}`))
                         ? 'opacity-90'
                         : 'opacity-20 grayscale blur-[2px]'
                     }`}
                  />
                </div>

                <div className="w-full bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-4 rounded-2xl flex items-center justify-center gap-2 border border-gray-200 dark:border-gray-700 lya:border-lya-border/30 shadow-sm">
                  <LinkIcon className="w-5 h-5 text-gray-500 lya:text-lya-text/50 shrink-0" />
                  <span className="text-base text-gray-700 dark:text-gray-300 lya:text-lya-text/80 font-bold tracking-wide text-center truncate">
                    {previewMesa?.isMenu
                      ? `${displayBaseUrl}/menu`
                      : previewMesa?.isLlevar
                        ? `${displayBaseUrl}/llevar`
                        : `${displayBaseUrl}/m/${previewMesa?.number}`}
                  </span>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {createPortal(
        <AnimatePresence>
          {showToggleModal && (
            <motion.div 
              key="modal-toggle" 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="fixed inset-0 z-[200] flex items-center justify-center p-4"
            >
              <div 
                onClick={(e) => { e.stopPropagation(); if (!isTogglingQr) setShowToggleModal(false); }}
                className="absolute inset-0 bg-gray-900/40 dark:bg-black/60 lya:bg-lya-dark/50 backdrop-blur-sm transition-colors"
              />
              <motion.div 
                initial={{ scale: 0.95, opacity: 0, y: 20 }} 
                animate={{ scale: 1, opacity: 1, y: 0 }} 
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface p-8 rounded-[2.5rem] shadow-2xl relative z-10 w-full max-w-[380px] flex flex-col items-center border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 transition-colors transform-gpu antialiased"
              >
                <div className="w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-5 shadow-sm bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500">
                  {isQrActive ? <PowerOff size={32} strokeWidth={2} className="text-red-500" /> : <Power size={32} strokeWidth={2} className="text-green-500 lya:text-lya-secondary" />}
                </div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text mb-4 tracking-tight text-center">
                  {isQrActive ? '¿Suspender Servicio QR?' : '¿Reactivar Servicio QR?'}
                </h3>
                
                <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 font-medium text-sm mb-8 leading-relaxed px-2 text-justify">
                  {isQrActive 
                    ? 'Al apagar el servicio, cualquier cliente que intente escanear los QRs de pedido verá una pantalla de bloqueo. El QR de Menú Solo Vista seguirá funcionando para consultas y los clientes con orden confirmada conservarán su ticket.'
                    : 'Al activar el servicio, todos los códigos QR volverán a ser operativos y los clientes podrán comenzar a crear órdenes inmediatamente.'
                  }
                </p>
                
                <div className="flex gap-3 w-full">
                  <motion.button 
                    whileTap={!isTogglingQr ? { scale: 0.95 } : {}}
                    onClick={(e) => { e.stopPropagation(); setShowToggleModal(false); }}
                    disabled={isTogglingQr}
                    className="flex-[1] py-4 bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg md:hover:bg-gray-200 dark:md:hover:bg-gray-700 lya:hover:bg-lya-border/30 text-gray-700 dark:text-gray-300 lya:text-lya-text rounded-2xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed outline-none select-none"
                  >
                    Cancelar
                  </motion.button>
                  <motion.button 
                    whileTap={!isTogglingQr ? { scale: 0.95 } : {}}
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        const success = await toggleQrService(!isQrActive);
                        if(success) {
                          setShowToggleModal(false);
                          showLocalToast(
                            isQrActive ? 'Servicio QR Suspendido por seguridad.' : 'Servicio QR Reactivado con éxito.',
                            'success'
                          );
                        } else {
                          showLocalToast('No se pudo actualizar el estado del servicio QR.', 'error');
                        }
                      } catch(err) {
                        showLocalToast('Error de conexión al modificar el estado QR.', 'error');
                      }
                    }} 
                    disabled={isTogglingQr}
                    className={`flex-[1.5] py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:shadow-none text-white shadow-lg outline-none select-none ${
                      isQrActive 
                        ? 'bg-red-500 md:hover:bg-red-600 shadow-red-500/30' 
                        : 'bg-gray-900 md:hover:bg-gray-800 dark:bg-gray-100 dark:md:hover:bg-white dark:text-gray-900 lya:bg-lya-text lya:text-lya-surface'
                    }`}
                  >
                    {isTogglingQr ? (
                      <>
                        <Loader2 size={18} className="animate-spin pointer-events-none" />
                        <span className="pointer-events-none">Guardando...</span>
                      </>
                    ) : (
                      <span className="pointer-events-none">{isQrActive ? 'Sí, Suspender' : 'Sí, Reactivar'}</span>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {createPortal(
        <AnimatePresence>
          {mesaToDelete && (
            <motion.div 
              key="modal-delete" 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="fixed inset-0 z-[200] flex items-center justify-center p-4"
            >
              <div 
                onClick={(e) => { e.stopPropagation(); if (removingId !== mesaToDelete?.id) setMesaToDelete(null); }}
                className="absolute inset-0 bg-gray-900/40 dark:bg-black/60 lya:bg-lya-dark/50 backdrop-blur-sm transition-colors"
              />
              <motion.div 
                initial={{ scale: 0.95, opacity: 0, y: 20 }} 
                animate={{ scale: 1, opacity: 1, y: 0 }} 
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface p-8 rounded-[2.5rem] shadow-2xl relative z-10 w-full max-w-[360px] flex flex-col items-center border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 transition-colors transform-gpu antialiased"
              >
                <div className="w-16 h-16 bg-red-100 dark:bg-red-500/20 text-red-500 lya:bg-red-500/20 mx-auto rounded-full flex items-center justify-center mb-5 shadow-sm">
                  <AlertCircle size={32} strokeWidth={1.5} />
                </div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text mb-2 tracking-tight text-center">
                  ¿Eliminar Mesa {mesaToDelete?.number}?
                </h3>
                
                <p className="text-gray-500 dark:text-gray-400 lya:text-lya-text/60 font-medium text-sm mb-8 leading-relaxed px-2 text-justify">
                  Esta acción no se puede deshacer. Las demás mesas se reordenarán automáticamente.
                </p>
                
                <div className="flex gap-3 w-full">
                  <motion.button 
                    whileTap={removingId !== mesaToDelete?.id ? { scale: 0.95 } : {}}
                    onClick={(e) => { e.stopPropagation(); setMesaToDelete(null); }}
                    disabled={removingId === mesaToDelete?.id}
                    className="flex-[1] py-4 bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg md:hover:bg-gray-200 dark:md:hover:bg-gray-700 lya:hover:bg-lya-border/30 text-gray-700 dark:text-gray-300 lya:text-lya-text rounded-2xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed outline-none select-none"
                  >
                    Cancelar
                  </motion.button>
                  <motion.button 
                    whileTap={removingId !== mesaToDelete?.id ? { scale: 0.95 } : {}}
                    onClick={async (e) => {
                      e.stopPropagation();
                      const success = await removeMesa(mesaToDelete?.id);
                      if (success) {
                        setMesaToDelete(null);
                      }
                    }} 
                    disabled={removingId === mesaToDelete?.id}
                    className="flex-[1.5] py-4 bg-red-500 md:hover:bg-red-600 disabled:bg-gray-300 dark:disabled:bg-gray-800 text-white rounded-2xl font-bold transition-all shadow-lg shadow-red-500/30 dark:shadow-red-900/40 flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:shadow-none disabled:text-gray-500 outline-none select-none"
                  >
                    {removingId === mesaToDelete?.id ? (
                      <>
                        <Loader2 size={18} className="animate-spin pointer-events-none" />
                        <span className="pointer-events-none">Eliminando...</span>
                      </>
                    ) : (
                      <span className="pointer-events-none">Eliminar Mesa</span>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

    </motion.div>
  );
};

export default QrControlPage;