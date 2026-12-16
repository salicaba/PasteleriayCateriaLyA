// frontend/src/modules/cafeteria/views/QrLabelsModal.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  X, QrCode, Search, Loader2, Plus, Minus, FileDown, Palette, Grid3X3,
  CheckSquare, Square, RotateCcw, Layers, ScanLine
} from 'lucide-react';
import logoLya from '../../../assets/logo.jpeg';
import { CustomSelectDropdown } from '../../../components/CustomSelectDropdown';
import {
  QR_LABEL_PRESETS,
  downloadQrLabelsPdf,
} from '../utils/qrLabelsPdf';

// ==========================================
// 🏷️ TARJETA VISUAL DE ETIQUETA QR (VISTA PREVIA REAL)
// ==========================================
const QrLabelVisualCard = ({
  item,
  isLya,
  showUrl,
  showCutGuides,
  onClick,
}) => (
  <div
    onClick={onClick}
    className={`${onClick ? 'cursor-pointer' : ''} rounded-2xl p-3 border-2 transition-colors select-none ${
      showCutGuides ? 'border-dashed' : 'border-solid'
    } ${
      isLya
        ? 'bg-[#FAF6F0] border-[#DEC6A7] text-[#3E2723]'
        : 'bg-white border-gray-300 text-gray-900'
    }`}
  >
    <div className="flex items-center gap-2.5 mb-2">
      <img
        src={logoLya}
        alt="Logo Lya"
        className={`w-9 h-9 rounded-full object-cover shrink-0 border-2 ${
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
        <p className="text-sm font-black leading-tight truncate mt-0.5">
          {item.title}
        </p>
      </div>
    </div>

    <p
      className={`text-[10px] font-extrabold text-center leading-snug mb-2 px-2 py-1 rounded-md truncate ${
        isLya ? 'bg-[#F1E6D6] text-[#6D3B1A]' : 'bg-gray-100 text-gray-700'
      }`}
    >
      {item.subtitle}
    </p>

    <div className="bg-white rounded-xl p-2.5 border border-black/10 flex items-center justify-center">
      <QRCodeSVG
        value={item.qrValue}
        size={96}
        level="Q"
        bgColor="#ffffff"
        fgColor="#000000"
      />
    </div>

    {showUrl && (
      <p
        className={`text-center font-mono text-[10px] font-black tracking-wide mt-1.5 truncate ${
          isLya ? 'text-[#5D4037]' : 'text-gray-800'
        }`}
      >
        {item.displayUrl}
      </p>
    )}
  </div>
);

// ==========================================
// 🚀 MODAL PRINCIPAL: IMPRESIÓN DE QRs EN HOJA CARTA
// ==========================================
export const QrLabelsModal = ({
  isOpen,
  onClose,
  mesas = [],
  baseUrl,
  displayBaseUrl,
  showToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL'); // 'ALL' | 'salon' | 'publico'

  // Cantidades por ID de QR: { [id]: cantidadCopias }
  const [labelCounts, setLabelCounts] = useState({});

  // Configuración de Hoja Carta (homologada con Cafetería y Pastelería)
  const [presetKey, setPresetKey] = useState('medium'); // 'compact' (9) | 'medium' (4) | 'large' (2)
  const [labelTheme, setLabelTheme] = useState('lya'); // 'lya' | 'ink_saver'
  const [showUrl, setShowUrl] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Refs ocultos con los QRCodeSVG puros de TODOS los elementos (para exportar sin depender de filtros)
  const hiddenSvgRefs = useRef({});

  // Catálogo completo de QRs disponibles (Público + Mesas)
  const allQrItems = useMemo(() => {
    const list = [
      {
        id: 'menu',
        title: 'Menú',
        subtitle: 'Escanea para ver nuestro menú',
        qrValue: `${baseUrl}/menu`,
        displayUrl: `${displayBaseUrl}/menu`,
        zone: 'publico',
        categoryLabel: 'Menú Solo Vista',
      },
      {
        id: 'llevar',
        title: 'Mostrador',
        subtitle: 'Ordena sin filas',
        qrValue: `${baseUrl}/llevar?qr=true`,
        displayUrl: `${displayBaseUrl}/llevar`,
        zone: 'publico',
        categoryLabel: 'Para Llevar',
      },
    ];

    mesas.forEach((mesa) => {
      list.push({
        id: mesa.id,
        title: `Mesa ${mesa.number}`,
        subtitle: 'Escanea para ordenar',
        qrValue: `${baseUrl}/m/${mesa.number}?qr=true`,
        displayUrl: `${displayBaseUrl}/m/${mesa.number}`,
        zone: 'salon',
        categoryLabel: 'Salón',
      });
    });

    return list;
  }, [mesas, baseUrl, displayBaseUrl]);

  const itemsById = useMemo(() => {
    const map = {};
    allQrItems.forEach((item) => {
      map[item.id] = item;
    });
    return map;
  }, [allQrItems]);

  // Al abrir el modal, preseleccionamos 1 copia de cada QR (como antes, pero editable)
  useEffect(() => {
    if (!isOpen) return;
    const initial = {};
    allQrItems.forEach((item) => {
      initial[item.id] = 1;
    });
    setLabelCounts(initial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Limpiar IDs si una mesa es eliminada en tiempo real mientras el modal está abierto
  useEffect(() => {
    setLabelCounts((prev) => {
      let changed = false;
      const next = {};
      Object.entries(prev).forEach(([id, qty]) => {
        if (itemsById[id]) {
          next[id] = qty;
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [itemsById]);

  const filteredQrItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase().replace(/'/g, '-');
    return allQrItems.filter((item) => {
      if (zoneFilter !== 'ALL' && item.zone !== zoneFilter) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.categoryLabel} ${item.displayUrl}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allQrItems, searchTerm, zoneFilter]);

  const resolvedQueue = useMemo(() => {
    const list = [];
    allQrItems.forEach((item) => {
      const qty = Number(labelCounts[item.id]) || 0;
      if (qty > 0) {
        list.push({ item, qty });
      }
    });
    return list;
  }, [allQrItems, labelCounts]);

  const totalLabelsSelected = useMemo(
    () => resolvedQueue.reduce((acc, entry) => acc + entry.qty, 0),
    [resolvedQueue]
  );

  const currentPreset = QR_LABEL_PRESETS[presetKey];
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
      filteredQrItems.forEach((item) => {
        if (!next[item.id] || next[item.id] <= 0) next[item.id] = 1;
      });
      return next;
    });
  };

  const handleClearSelection = () => {
    setLabelCounts({});
  };

  // ==========================================
  // 📄 GENERAR Y DESCARGAR PDF CARTA
  // ==========================================
  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    if (totalLabelsSelected === 0) {
      showToast?.('Selecciona al menos un código QR antes de descargar', 'error');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const { totalLabels, totalPages: pages } = await downloadQrLabelsPdf(
        resolvedQueue,
        hiddenSvgRefs.current,
        {
          presetKey,
          labelTheme,
          showUrl,
          showCutGuides,
          filePrefix: 'Control-QRs-Lya',
        }
      );

      showToast?.(
        `PDF descargado (${totalLabels} QR${totalLabels !== 1 ? 's' : ''} en ${pages} hoja${pages > 1 ? 's' : ''} Carta)`,
        'success'
      );
    } catch (error) {
      console.error('Error al generar PDF de QRs:', error);
      showToast?.('Error al generar el PDF de códigos QR', 'error');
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
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-3 sm:p-4"
    >
      {/* Contenedor oculto con los SVG puros para garantizar la exportación incluso con filtros activos */}
      <div
        aria-hidden="true"
        style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
      >
        {allQrItems.map((item) => (
          <div key={`export-qr-${item.id}`}>
            <QRCodeSVG
              ref={(el) => {
                if (el) hiddenSvgRefs.current[item.id] = el;
                else delete hiddenSvgRefs.current[item.id];
              }}
              value={item.qrValue}
              size={256}
              level="Q"
              bgColor="#ffffff"
              fgColor="#000000"
            />
          </div>
        ))}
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
            <div className="bg-orange-100 dark:bg-orange-900/30 lya:bg-lya-primary/20 text-orange-600 dark:text-orange-400 lya:text-lya-primary p-3 rounded-2xl border border-orange-200/60 dark:border-orange-800/40 lya:border-lya-primary/30 shrink-0">
              <ScanLine size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text tracking-tight leading-tight">
                Etiquetas QR en Hoja Carta
              </h2>
              <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 leading-snug">
                Elige el tamaño, diseño y copias de cada QR para imprimir en Hoja Carta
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

        {/* 2. BUSCADOR Y FILTROS (MISMO ORDEN QUE CAFETERÍA Y PASTELERÍA) */}
        <div className="relative z-30 px-5 sm:px-6 md:px-8 py-3.5 bg-gray-50/90 dark:bg-gray-950/90 lya:bg-lya-bg border-b border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 lya:text-lya-text/40" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por Mesa, Mostrador o Menú..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-sm font-normal text-gray-800 dark:text-white lya:text-lya-text placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-gray-500 lya:placeholder:text-lya-text/40 outline-none focus:border-orange-500 lya:focus:border-lya-primary transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 md:hover:text-gray-600 dark:md:hover:text-gray-200 lya:text-lya-text/40 lya:md:hover:text-lya-text rounded-full transition-colors"
                  title="Limpiar búsqueda"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <CustomSelectDropdown
              value={zoneFilter}
              onChange={setZoneFilter}
              icon={QrCode}
              className="sm:w-64 shrink-0"
              options={[
                { value: 'ALL', label: `Todas las zonas (${allQrItems.length})` },
                { value: 'salon', label: `Solo Mesas (${mesas.length})` },
                { value: 'publico', label: 'Solo Público (Mostrador / Menú)' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
              Mostrando {filteredQrItems.length} código{filteredQrItems.length !== 1 ? 's' : ''} QR listo{filteredQrItems.length !== 1 ? 's' : ''} para imprimir
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                disabled={filteredQrItems.length === 0}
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
        </div>

        {/* 3. CONFIGURACIÓN DE HOJA CARTA (TAMAÑOS + TEMA + OPCIONES) */}
        <div className="px-5 sm:px-6 md:px-8 py-3 bg-white dark:bg-gray-900 lya:bg-lya-surface border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Grid3X3 size={14} className="text-gray-400 shrink-0" />
              <div className="flex flex-wrap bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
                {Object.values(QR_LABEL_PRESETS).map((preset) => (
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
          </div>
        </div>

        {/* 4. CUADRÍCULA DE TARJETAS QR CON CANTIDAD DE COPIAS */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
          {filteredQrItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <QrCode size={48} className="text-gray-300 dark:text-gray-700 mb-3" />
              <p className="text-sm font-bold text-gray-500">
                No se encontraron códigos QR con ese filtro.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-6">
              {filteredQrItems.map((item) => {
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
                        <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-500 truncate">
                          {item.categoryLabel}
                        </span>
                      </button>

                      {isSelected && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 lya:bg-lya-primary/15 lya:text-lya-primary shrink-0">
                          {qty} copia{qty !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <QrLabelVisualCard
                      item={item}
                      isLya={labelTheme === 'lya'}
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
                  {totalLabelsSelected} QR{totalLabelsSelected !== 1 ? 's' : ''}
                </strong>
                <span>({resolvedQueue.length} acceso{resolvedQueue.length !== 1 ? 's' : ''}) ·</span>
                <strong className="font-black">
                  {totalPages} hoja{totalPages !== 1 ? 's' : ''} Carta
                </strong>
                <span>({currentPreset.shortLabel} · {currentPreset.usageHint})</span>
              </span>
            ) : (
              <span className="text-gray-400 dark:text-gray-500">
                Selecciona los códigos QR y cuántas copias deseas imprimir en Hoja Carta.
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