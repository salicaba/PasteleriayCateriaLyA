// frontend/src/modules/admin/views/settings-tabs/AccountsLabelsModal.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  X, Landmark, Loader2, Plus, Minus, FileDown, Palette, Grid3X3,
  CheckSquare, Square, RotateCcw, Layers, QrCode
} from 'lucide-react';
import logoLya from '../../../../assets/logo.jpeg';
import {
  ACCOUNTS_LABEL_PRESETS,
  downloadAccountsLabelsPdf,
} from '../../utils/accountsLabelsPdf';

// ==========================================
// 🏷️ TARJETA VISUAL DE VISTA PREVIA EN VIVO
// ==========================================
const AccountLabelVisualCard = ({
  item,
  qrValue,
  displayUrl,
  whatsappNumber,
  isLya,
  showWhatsapp,
  showUrl,
  showCutGuides,
  onClick,
}) => {
  const showQr = item.mode === 'qr_only' || item.mode === 'combo';
  const showAccounts = item.mode === 'accounts_only' || item.mode === 'combo';

  return (
    <div
      onClick={onClick}
      className={`${onClick ? 'cursor-pointer' : ''} rounded-2xl p-3 border-2 transition-colors select-none flex flex-col gap-2 ${
        showCutGuides ? 'border-dashed' : 'border-solid'
      } ${
        isLya
          ? 'bg-[#FAF6F0] border-[#DEC6A7] text-[#3E2723]'
          : 'bg-white border-gray-300 text-gray-900'
      }`}
    >
      {/* Cabecera */}
      <div className="flex items-center gap-2.5">
        <img
          src={logoLya}
          alt="Logo Lya"
          className={`w-8 h-8 rounded-full object-cover shrink-0 border-2 ${
            isLya ? 'border-[#78350F]' : 'border-gray-800'
          }`}
        />
        <div className="min-w-0 flex-1">
          <p
            className={`text-[9px] font-black tracking-wide leading-none truncate ${
              isLya ? 'text-[#78350F]' : 'text-gray-500'
            }`}
          >
            Lya Pastelería & Cafetería
          </p>
          <p className="text-xs font-black leading-tight truncate mt-0.5">
            {item.pdfTitle}
          </p>
        </div>
      </div>

      {/* MODO SOLO QR */}
      {item.mode === 'qr_only' && (
        <>
          <p
            className={`text-[10px] font-extrabold text-center leading-snug px-2 py-1 rounded-md truncate ${
              isLya ? 'bg-[#F1E6D6] text-[#6D3B1A]' : 'bg-gray-100 text-gray-700'
            }`}
          >
            Escanea para copiar las cuentas
          </p>
          <div className="bg-white rounded-xl p-2.5 border border-black/10 flex items-center justify-center">
            <QRCodeSVG value={qrValue} size={86} level="M" bgColor="#ffffff" fgColor="#000000" />
          </div>
          {showWhatsapp && whatsappNumber && (
            <p
              className={`text-center text-[10px] font-black truncate ${
                isLya ? 'text-[#78350F]' : 'text-gray-700'
              }`}
            >
              WhatsApp: {whatsappNumber}
            </p>
          )}
          {showUrl && (
            <p
              className={`text-center font-mono text-[9px] font-black tracking-wide truncate ${
                isLya ? 'text-[#5D4037]' : 'text-gray-800'
              }`}
            >
              {displayUrl}
            </p>
          )}
        </>
      )}

      {/* BLOQUE DE CUENTAS (SOLO CUENTAS O COMBO) */}
      {showAccounts && (
        <div className="space-y-1.5">
          {item.accounts.slice(0, 3).map((acc) => (
            <div
              key={acc.id}
              className={`rounded-xl p-2 bg-white border text-[10px] space-y-0.5 ${
                isLya ? 'border-[#E6CEB6]' : 'border-gray-200'
              }`}
            >
              <p
                className={`font-black truncate ${
                  isLya ? 'text-[#78350F]' : 'text-gray-900'
                }`}
              >
                {acc.bank_name}
              </p>
              {acc.account_holder && (
                <p className="text-[9px] font-bold opacity-80 truncate">
                  Titular: {acc.account_holder}
                </p>
              )}
              {acc.account_number && (
                <p className="font-mono text-[9px] font-black truncate">
                  Cuenta: {acc.account_number}
                </p>
              )}
              {acc.clabe && (
                <p className="font-mono text-[9px] font-black truncate">
                  CLABE: {acc.clabe}
                </p>
              )}
            </div>
          ))}
          {item.accounts.length > 3 && (
            <p className="text-[9px] font-bold text-center opacity-70">
              +{item.accounts.length - 3} cuenta(s) más
            </p>
          )}
        </div>
      )}

      {/* PIE COMBO (TEXTO + QR INTEGRADO) */}
      {item.mode === 'combo' && showQr && (
        <div className="flex items-stretch gap-2 pt-0.5">
          <div
            className={`flex-1 min-w-0 rounded-xl p-2 flex flex-col justify-center gap-0.5 ${
              isLya ? 'bg-[#F1E6D6] text-[#6D3B1A]' : 'bg-gray-100 text-gray-700'
            }`}
          >
            <p className="text-[9px] font-black leading-tight">Escanea para copiar</p>
            {showWhatsapp && whatsappNumber && (
              <p className="text-[9px] font-bold truncate">WA: {whatsappNumber}</p>
            )}
            {showUrl && (
              <p className="font-mono text-[8px] font-bold truncate opacity-85">{displayUrl}</p>
            )}
          </div>
          <div className="bg-white rounded-xl p-1.5 border border-black/10 shrink-0 flex items-center justify-center">
            <QRCodeSVG value={qrValue} size={46} level="M" bgColor="#ffffff" fgColor="#000000" />
          </div>
        </div>
      )}

      {/* PIE SOLO CUENTAS (AVISO WHATSAPP) */}
      {item.mode === 'accounts_only' && showWhatsapp && (
        <div
          className={`rounded-xl px-2 py-1.5 text-[9px] font-bold text-center leading-snug ${
            isLya ? 'bg-[#F1E6D6] text-[#6D3B1A]' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {whatsappNumber
            ? `Envía comprobante al WhatsApp ${whatsappNumber}`
            : 'Muestra tu comprobante al mesero'}
        </div>
      )}
    </div>
  );
};

// ==========================================
// 🚀 MODAL PRINCIPAL: IMPRESIÓN DE CUENTAS Y QR EN HOJA CARTA
// ==========================================
export const AccountsLabelsModal = ({
  isOpen,
  onClose,
  accounts = [],
  whatsappNumber = '',
  baseUrl,
  displayBaseUrl,
  initialSelection = 'combo_all', // 'qr_only' | 'combo_all' | 'accounts_all'
  showNotification,
}) => {
  const [modeFilter, setModeFilter] = useState('ALL'); // 'ALL' | 'qr_only' | 'combo' | 'accounts_only'
  const [includeQrOnSingleAccounts, setIncludeQrOnSingleAccounts] = useState(false);

  // Cantidades por ID de tarjeta: { [id]: copias }
  const [labelCounts, setLabelCounts] = useState({});

  // Configuración de Hoja Carta (homologada con Cafetería, Pastelería y Control QR)
  const [presetKey, setPresetKey] = useState('medium'); // 'compact' (9) | 'medium' (4) | 'large' (2)
  const [labelTheme, setLabelTheme] = useState('lya'); // 'lya' | 'ink_saver'
  const [showWhatsapp, setShowWhatsapp] = useState(true);
  const [showUrl, setShowUrl] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const hiddenQrSvgRef = useRef(null);

  const qrValue = `${baseUrl}/transferencias`;
  const displayUrl = `${displayBaseUrl}/transferencias`;

  // Catálogo de tarjetas imprimibles (Solo QR, Combo Cuentas + QR, Solo Cuentas, e Individuales si hay 2+)
  const allCardItems = useMemo(() => {
    const list = [
      {
        id: 'qr_only',
        mode: 'qr_only',
        badge: 'Solo QR',
        pdfTitle: 'Transferencias',
        accounts: [],
      },
    ];

    if (accounts.length > 0) {
      list.push(
        {
          id: 'combo_all',
          mode: 'combo',
          badge: 'Cuentas + QR',
          pdfTitle: 'Datos de Transferencia',
          accounts,
        },
        {
          id: 'accounts_all',
          mode: 'accounts_only',
          badge: 'Solo Cuentas',
          pdfTitle: 'Datos de Transferencia',
          accounts,
        }
      );

      if (accounts.length > 1) {
        accounts.forEach((acc) => {
          list.push({
            id: `single_${acc.id}`,
            mode: includeQrOnSingleAccounts ? 'combo' : 'accounts_only',
            badge: includeQrOnSingleAccounts ? `${acc.bank_name} + QR` : `Solo ${acc.bank_name}`,
            pdfTitle: `Transferencia · ${acc.bank_name}`,
            accounts: [acc],
          });
        });
      }
    }

    return list;
  }, [accounts, includeQrOnSingleAccounts]);

  // Pre-selección inteligente según desde qué botón abrió el usuario el modal
  useEffect(() => {
    if (!isOpen) return;
    setModeFilter('ALL');
    if (initialSelection === 'qr_only' || accounts.length === 0) {
      setLabelCounts({ qr_only: 4 });
    } else if (initialSelection === 'accounts_all') {
      setLabelCounts({ accounts_all: 2 });
    } else {
      setLabelCounts({ combo_all: 2 });
    }
  }, [isOpen, initialSelection, accounts.length]);

  const filteredCards = useMemo(() => {
    if (modeFilter === 'ALL') return allCardItems;
    return allCardItems.filter((item) => item.mode === modeFilter);
  }, [allCardItems, modeFilter]);

  const resolvedQueue = useMemo(() => {
    const list = [];
    allCardItems.forEach((item) => {
      const qty = Number(labelCounts[item.id]) || 0;
      if (qty > 0) list.push({ item, qty });
    });
    return list;
  }, [allCardItems, labelCounts]);

  const totalLabelsSelected = useMemo(
    () => resolvedQueue.reduce((acc, entry) => acc + entry.qty, 0),
    [resolvedQueue]
  );

  const currentPreset = ACCOUNTS_LABEL_PRESETS[presetKey];
  const labelsPerPage = currentPreset.cols * currentPreset.rows;
  const totalPages = totalLabelsSelected > 0 ? Math.ceil(totalLabelsSelected / labelsPerPage) : 0;

  // ==========================================
  // ⚡ ACCIONES DE SELECCIÓN Y COPIAS
  // ==========================================
  const toggleItemSelection = (id) => {
    setLabelCounts((prev) => {
      const current = Number(prev[id]) || 0;
      if (current > 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: 1 };
    });
  };

  const adjustItemQty = (id, delta) => {
    setLabelCounts((prev) => {
      const nextQty = Math.max(0, Math.min(200, (Number(prev[id]) || 0) + delta));
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: nextQty };
    });
  };

  const setItemQty = (id, rawQty) => {
    const parsed = Math.max(0, Math.min(200, parseInt(rawQty, 10) || 0));
    setLabelCounts((prev) => {
      if (parsed <= 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: parsed };
    });
  };

  const handleSelectAllVisible = () => {
    setLabelCounts((prev) => {
      const next = { ...prev };
      filteredCards.forEach((item) => {
        if (!next[item.id] || next[item.id] <= 0) next[item.id] = 1;
      });
      return next;
    });
  };

  const handleClearSelection = () => setLabelCounts({});

  // ==========================================
  // 📄 GENERAR Y DESCARGAR PDF CARTA
  // ==========================================
  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    if (totalLabelsSelected === 0) {
      showNotification?.('error', 'Selecciona al menos una tarjeta y su cantidad antes de descargar');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const { totalLabels, totalPages: pages } = await downloadAccountsLabelsPdf(
        resolvedQueue,
        hiddenQrSvgRef.current,
        {
          presetKey,
          labelTheme,
          whatsappNumber,
          displayUrl,
          showWhatsapp,
          showUrl,
          showCutGuides,
          filePrefix: 'Cuentas-Transferencia-Lya',
        }
      );

      showNotification?.(
        'success',
        `PDF descargado (${totalLabels} tarjeta${totalLabels !== 1 ? 's' : ''} en ${pages} hoja${pages > 1 ? 's' : ''} Carta)`
      );
    } catch (error) {
      console.error('Error al generar PDF de cuentas:', error);
      showNotification?.('error', 'Ocurrió un error al generar el PDF');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => !isGeneratingPdf && onClose()}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-3 sm:p-4"
    >
      {/* SVG puro oculto del QR de /transferencias para exportación vectorial a alta resolución */}
      <div
        aria-hidden="true"
        style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
      >
        <QRCodeSVG
          ref={hiddenQrSvgRef}
          value={qrValue}
          size={256}
          level="M"
          bgColor="#ffffff"
          fgColor="#000000"
        />
      </div>

      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg w-full max-w-5xl rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col h-[92vh] border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 relative"
      >
        {/* 1. HEADER */}
        <div className="p-5 sm:p-6 md:px-8 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/40 flex justify-between items-center gap-4 bg-white dark:bg-gray-900 lya:bg-lya-surface shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="bg-emerald-100 dark:bg-emerald-900/30 lya:bg-lya-primary/20 text-emerald-600 dark:text-emerald-400 lya:text-lya-primary p-3 rounded-2xl border border-emerald-200/60 dark:border-emerald-800/40 lya:border-lya-primary/30 shrink-0">
              <Landmark size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text tracking-tight leading-tight">
                Tarjetas de Cuentas y QR (Hoja Carta)
              </h2>
              <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 leading-snug">
                Imprime solo QR, solo cuentas bancarias o ambos combinados en el tamaño que prefieras
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={isGeneratingPdf}
            onClick={onClose}
            className="p-2.5 sm:p-3 bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-border/30 lya:md:hover:bg-lya-border/50 text-gray-600 dark:text-gray-400 lya:text-lya-text/60 rounded-xl transition-colors outline-none shrink-0 disabled:opacity-50"
          >
            <X size={20} />
          </motion.button>
        </div>

        {/* 2. FILTROS DE FORMATO + ACCIONES RÁPIDAS */}
        <div className="px-5 sm:px-6 md:px-8 py-3.5 bg-gray-50/90 dark:bg-gray-950/90 lya:bg-lya-bg border-b border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap bg-white dark:bg-gray-900 lya:bg-lya-surface p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 gap-1">
            {[
              { id: 'ALL', label: `Todos (${allCardItems.length})` },
              { id: 'qr_only', label: 'Solo QR' },
              ...(accounts.length > 0
                ? [
                    { id: 'combo', label: 'Cuentas + QR' },
                    { id: 'accounts_only', label: 'Solo Cuentas' },
                  ]
                : []),
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                  modeFilter === opt.id
                    ? 'bg-orange-500 lya:bg-lya-primary text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              disabled={filteredCards.length === 0}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-xs font-black text-gray-700 dark:text-gray-200 lya:text-lya-text md:hover:border-orange-400 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <CheckSquare size={15} className="text-orange-500 lya:text-lya-primary" />
              <span>Marcar todos</span>
            </button>
            <button
              type="button"
              onClick={handleClearSelection}
              disabled={totalLabelsSelected === 0}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-xs font-black text-gray-500 dark:text-gray-400 md:hover:text-red-500 flex items-center gap-1.5 disabled:opacity-40 transition-colors"
            >
              <RotateCcw size={14} />
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        {/* 3. CONFIGURACIÓN DE HOJA CARTA (TAMAÑOS + TEMA + OPCIONES) */}
        <div className="px-5 sm:px-6 md:px-8 py-3 bg-white dark:bg-gray-900 lya:bg-lya-surface border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Grid3X3 size={14} className="text-gray-400 shrink-0" />
              <div className="flex flex-wrap bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
                {Object.values(ACCOUNTS_LABEL_PRESETS).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPresetKey(preset.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                      presetKey === preset.id
                        ? 'bg-orange-500 lya:bg-lya-primary text-white shadow-sm'
                        : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Palette size={14} className="text-gray-400 shrink-0" />
              <div className="flex bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setLabelTheme('lya')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                    labelTheme === 'lya'
                      ? 'bg-[#78350F] text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70'
                  }`}
                >
                  Color Lya
                </button>
                <button
                  type="button"
                  onClick={() => setLabelTheme('ink_saver')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                    labelTheme === 'ink_saver'
                      ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70'
                  }`}
                >
                  Ahorro Tinta
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text pt-0.5">
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showWhatsapp}
                onChange={(e) => setShowWhatsapp(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar WhatsApp / aviso</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showUrl}
                onChange={(e) => setShowUrl(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar enlace (URL)</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => setShowCutGuides(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar líneas de recorte</span>
            </label>
            {accounts.length > 1 && (
              <label className="flex items-center gap-1.5 cursor-pointer select-none text-violet-600 dark:text-violet-400 lya:text-lya-secondary">
                <input
                  type="checkbox"
                  checked={includeQrOnSingleAccounts}
                  onChange={(e) => setIncludeQrOnSingleAccounts(e.target.checked)}
                  className="accent-violet-500 w-4 h-4 rounded"
                />
                <span>Incluir QR en tarjetas individuales</span>
              </label>
            )}
          </div>
        </div>

        {/* 4. CUADRÍCULA DE TARJETAS CON VISTA PREVIA Y COPIAS */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
          {filteredCards.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <QrCode size={48} className="text-gray-300 dark:text-gray-700 mb-3" />
              <p className="text-sm font-bold text-gray-500">
                No hay tarjetas disponibles para este filtro.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-6">
              {filteredCards.map((item) => {
                const qty = Number(labelCounts[item.id]) || 0;
                const isSelected = qty > 0;

                return (
                  <div
                    key={item.id}
                    className={`rounded-3xl p-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-2 transition-all flex flex-col gap-3 shadow-sm ${
                      isSelected
                        ? 'border-orange-500 dark:border-orange-500 lya:border-lya-primary shadow-orange-500/10'
                        : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleItemSelection(item.id)}
                        className="flex items-center gap-2 min-w-0 text-left outline-none"
                      >
                        {isSelected ? (
                          <CheckSquare size={18} className="text-orange-500 lya:text-lya-primary shrink-0" />
                        ) : (
                          <Square size={18} className="text-gray-300 dark:text-gray-600 shrink-0" />
                        )}
                        <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 truncate">
                          {item.badge}
                        </span>
                      </button>

                      {isSelected && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 lya:bg-lya-primary/15 lya:text-lya-primary shrink-0">
                          {qty} copia{qty !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <AccountLabelVisualCard
                      item={item}
                      qrValue={qrValue}
                      displayUrl={displayUrl}
                      whatsappNumber={whatsappNumber}
                      isLya={labelTheme === 'lya'}
                      showWhatsapp={showWhatsapp}
                      showUrl={showUrl}
                      showCutGuides={showCutGuides}
                      onClick={() => toggleItemSelection(item.id)}
                    />

                    <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustItemQty(item.id, -1)}
                          disabled={qty <= 0}
                          className="w-8 h-8 rounded-xl bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-bg text-gray-700 dark:text-gray-200 flex items-center justify-center disabled:opacity-35 transition-colors active:scale-90"
                        >
                          <Minus size={14} strokeWidth={2.5} />
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          value={qty === 0 ? '' : qty}
                          placeholder="0"
                          onChange={(e) => setItemQty(item.id, e.target.value)}
                          className="w-14 h-8 text-center rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 font-black text-sm text-gray-800 dark:text-white lya:text-lya-text outline-none focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() => adjustItemQty(item.id, 1)}
                          className="w-8 h-8 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white flex items-center justify-center transition-colors active:scale-90"
                        >
                          <Plus size={14} strokeWidth={2.5} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {[2, 4].map((inc) => (
                          <button
                            key={inc}
                            type="button"
                            onClick={() => adjustItemQty(item.id, inc)}
                            className="px-2 py-1.5 rounded-lg text-[11px] font-black bg-gray-100 md:hover:bg-orange-100 dark:bg-gray-800 dark:md:hover:bg-orange-900/30 lya:bg-lya-bg text-gray-600 dark:text-gray-300 md:hover:text-orange-600 transition-colors active:scale-95"
                          >
                            +{inc}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. FOOTER DE DESCARGA PDF */}
        <div className="p-4 sm:px-8 sm:py-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text text-center sm:text-left">
            {totalLabelsSelected > 0 ? (
              <span className="flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                <Layers size={15} className="text-orange-500 lya:text-lya-primary shrink-0" />
                <strong className="font-black text-orange-600 dark:text-orange-400 lya:text-lya-primary">
                  {totalLabelsSelected} tarjeta{totalLabelsSelected !== 1 ? 's' : ''}
                </strong>
                <span>({resolvedQueue.length} diseño{resolvedQueue.length !== 1 ? 's' : ''}) ·</span>
                <strong className="font-black">
                  {totalPages} hoja{totalPages !== 1 ? 's' : ''} Carta
                </strong>
                <span>({currentPreset.shortLabel} · {currentPreset.usageHint})</span>
              </span>
            ) : (
              <span className="text-gray-400 dark:text-gray-500">
                Elige las tarjetas (QR, Cuentas o Combo) y la cantidad de copias a imprimir.
              </span>
            )}
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={isGeneratingPdf || totalLabelsSelected === 0}
            onClick={handleDownloadPdf}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-orange-500 md:hover:bg-orange-600 dark:bg-orange-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/30 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed transition-all outline-none"
          >
            {isGeneratingPdf ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Generando PDF...</span>
              </>
            ) : (
              <>
                <FileDown size={18} strokeWidth={2.5} />
                <span>Descargar PDF (Hoja Carta)</span>
              </>
            )}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};