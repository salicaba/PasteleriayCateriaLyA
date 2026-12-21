// frontend/src/modules/pasteleria/views/PasteleriaLabelsModal.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import JsBarcode from 'jsbarcode';
import {
  X, ScanBarcode, Printer, Search, Loader2, Plus, Minus, FileDown,
  Palette, Grid3X3, CheckSquare, Square, RotateCcw, Tag,
  Trash2, Layers, Calendar, CheckCircle2, Store, PackagePlus,
  AlertTriangle, Clock
} from 'lucide-react';
import logoLya from '../../../assets/logo.jpeg';
import { CustomSelectDropdown } from '../../../components/CustomSelectDropdown';
import { CustomDatePicker } from '../../../components/CustomDatePicker';
import { CustomTimePicker } from '../../../components/CustomTimePicker';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import { usePasteleriaConfig } from '../controllers/usePasteleriaConfig';
import {
  crearLoteVitrinaReal,
  cancelarSobrantesVitrinaReal,
  marcarEtiquetasImpresasReal,
} from '../models/pedidosModel';
import {
  PASTELERIA_LABEL_PRESETS,
  normalizeStringArray,
  toLocalDateKey,
  extractOrderLabelMeta,
  downloadPasteleriaLabelsPdf,
} from '../utils/pasteleriaLabelsPdf';

// ==========================================
// 🏷️ VISTA PREVIA REAL DE CÓDIGO DE BARRAS
// ==========================================
const BarcodePreview = ({ value, height = 32 }) => {
  const canvasRef = useRef(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    try {
      setHasError(false);
      JsBarcode(canvasRef.current, String(value).trim(), {
        format: 'CODE128',
        width: 1.65,
        height,
        displayValue: false,
        margin: 4,
        background: '#FFFFFF',
        lineColor: '#111827',
      });
    } catch {
      setHasError(true);
    }
  }, [value, height]);

  if (hasError) {
    return (
      <div className="w-full py-2 px-2 bg-red-50 text-red-500 text-[10px] font-bold rounded text-center">
        Folio no válido para Code 128
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="max-w-full h-auto block mx-auto"
      style={{ maxHeight: `${height + 8}px` }}
    />
  );
};

// ==========================================
// 🏷️ TARJETA VISUAL DE ETIQUETA DE PASTELERÍA
// ==========================================
const PasteleriaLabelVisualCard = ({
  meta,
  isLya,
  showPrice,
  showPaymentStatus,
  showCutGuides,
  barcodeHeight = 32,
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
    <div className="flex items-start justify-between gap-2 mb-1.5">
      <div className="flex items-center gap-2 min-w-0">
        <img
          src={logoLya}
          alt="Logo Lya"
          className={`w-9 h-9 rounded-full object-cover shrink-0 border-2 ${
            isLya ? 'border-[#78350F]' : 'border-gray-800'
          }`}
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {meta.isVitrina && (
              <span
                className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider leading-none ${
                  isLya ? 'bg-amber-600 text-white' : 'bg-gray-900 text-white'
                }`}
              >
                VITRINA
              </span>
            )}
            <p
              className={`text-[9px] font-black tracking-wide leading-none truncate ${
                isLya ? 'text-[#78350F]' : 'text-gray-500'
              }`}
            >
              {meta.categoriaText}
            </p>
          </div>
          <p className="text-xs font-black leading-tight line-clamp-2 mt-0.5 break-words">
            {meta.cliente}
          </p>
        </div>
      </div>

      {showPrice && (
        <span
          className={`px-2 py-0.5 rounded-md text-[11px] font-black shrink-0 whitespace-nowrap ${
            isLya ? 'bg-[#78350F] text-white' : 'border border-gray-700 text-gray-900'
          }`}
        >
          ${meta.costoTotal.toFixed(2)}
        </span>
      )}
    </div>

    <div
      className={`text-[10px] font-extrabold leading-snug mb-1.5 px-2 py-1 rounded-md break-words space-y-0.5 ${
        isLya ? 'bg-[#F1E6D6] text-[#6D3B1A]' : 'bg-gray-100 text-gray-700'
      }`}
    >
      {meta.tamanoText && (
        <p className="truncate">
          <span className="opacity-70">Tamaño:</span> {meta.tamanoText}
        </p>
      )}
      {meta.saboresText && (
        <p className="truncate">
          <span className="opacity-70">Sabores:</span> {meta.saboresText}
        </p>
      )}
      {!meta.tamanoText && !meta.saboresText && (
        <p className="truncate">{meta.categoriaText}</p>
      )}
    </div>

    <div className="bg-white rounded-lg py-1 px-1.5 border border-black/5">
      <BarcodePreview value={meta.id} height={barcodeHeight} />
    </div>

    <div className="flex items-center justify-between gap-2 mt-1">
      <p
        className={`font-mono text-[10px] font-black tracking-wider truncate ${
          isLya ? 'text-[#5D4037]' : 'text-gray-800'
        }`}
      >
        {meta.id}
      </p>
      {showPaymentStatus && (
        <span
          className={`text-[9px] font-black uppercase tracking-wider shrink-0 ${
            meta.isPaid
              ? isLya
                ? 'text-emerald-700'
                : 'text-gray-900'
              : isLya
                ? 'text-red-700'
                : 'text-gray-700'
          }`}
        >
          {meta.paymentLabel}
        </span>
      )}
    </div>
  </div>
);

// Helper para formatear Date local a YYYY-MM-DDTHH:mm
const toDateTimeLocalString = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const h = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
};

// Por defecto +1 hora para que el lote nunca nazca vencido ni caiga en Atrasados
const getDefaultDateTimeLocal = () =>
  toDateTimeLocalString(new Date(Date.now() + 60 * 60 * 1000));

// ==========================================
// 🚀 MODAL PRINCIPAL: ETIQUETAS DE PASTELERÍA + LOTES DE VITRINA
// ==========================================
export const PasteleriaLabelsModal = ({
  isOpen,
  onClose,
  pedidos = [],
  onOrdersChanged,
  showToast,
  initialSelectedIds = [],
}) => {
  const { config } = usePasteleriaConfig();

  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'vitrina'

  // Filtros de Pestaña 1 (Solo pedidos sin entregar ni cancelar)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [originFilter, setOriginFilter] = useState('ALL'); // 'ALL' | 'ENCARGO' | 'VITRINA'
  const [dateFilter, setDateFilter] = useState('ALL'); // 'ALL' | 'TODAY' | 'TOMORROW' | 'CUSTOM'
  const [customDate, setCustomDate] = useState(() => toLocalDateKey(new Date()));

  // Cola de etiquetas seleccionadas: { [pedidoId]: cantidadCopias }
  const [labelCounts, setLabelCounts] = useState({});

  // Configuración de hoja Carta (homologada con Cafetería)
  const [presetKey, setPresetKey] = useState('medium');
  const [labelTheme, setLabelTheme] = useState('lya'); // 'lya' | 'ink_saver'
  const [showPrice, setShowPrice] = useState(true);
  const [showPaymentStatus, setShowPaymentStatus] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Estado de Pestaña 2 (Generar Lote de Vitrina - Multi-selección en Categoría, Tamaño y Sabor)
  const [vitrinaCategorias, setVitrinaCategorias] = useState([]);
  const [customCategoriaInput, setCustomCategoriaInput] = useState('');
  const [vitrinaPrefijo, setVitrinaPrefijo] = useState('');
  const [prefijoEditadoManual, setPrefijoEditadoManual] = useState(false);
  const [vitrinaTamanos, setVitrinaTamanos] = useState([]);
  const [customTamanoInput, setCustomTamanoInput] = useState('');
  const [vitrinaSabores, setVitrinaSabores] = useState([]);
  const [customSaborInput, setCustomSaborInput] = useState('');
  const [vitrinaPrecio, setVitrinaPrecio] = useState('');
  const [vitrinaCantidad, setVitrinaCantidad] = useState(10);
  const [vitrinaFecha, setVitrinaFecha] = useState(getDefaultDateTimeLocal);
  const [vitrinaDescripcion, setVitrinaDescripcion] = useState('');
  const [isCreatingLote, setIsCreatingLote] = useState(false);
  const [creatingMode, setCreatingMode] = useState(null); // 'pdf' | 'queue'

  // Reloj en tiempo real para bloquear fechas/horas ya pasadas
  const [nowTimestamp, setNowTimestamp] = useState(() => Date.now());

  // Candados para aplicar los valores por defecto SOLO una vez al abrir y nunca pisar ediciones/borrados del usuario
  const vitrinaDefaultsAppliedRef = useRef({
    categoria: false,
    tamano: false,
    sabor: false,
  });

  // Sub-modal de confirmación para cancelar sobrantes de vitrina
  const [showCancelSobrantesConfirm, setShowCancelSobrantesConfirm] = useState(false);
  const [isCancellingSobrantes, setIsCancellingSobrantes] = useState(false);

  // ESCÁNER DE CÓDIGO DE BARRAS PARA FILTRAR PEDIDOS (PED-...) EN ETIQUETAS
  useBarcodeScanner({
    enabled: isOpen && activeTab === 'orders' && !showCancelSobrantesConfirm,
    onScan: (scannedCode) => {
      const cleanCode = String(scannedCode || '').trim().replace(/'/g, '-');
      if (cleanCode) {
        setSearchTerm(cleanCode);
      }
    },
  });

  // Catálogos normalizados desde usePasteleriaConfig
  const configCategorias = useMemo(() => normalizeStringArray(config?.categorias), [config]);
  const configTamanos = useMemo(() => normalizeStringArray(config?.tamanos), [config]);
  const configSabores = useMemo(() => normalizeStringArray(config?.sabores), [config]);

  // Solo pedidos activos (sin entregar ni cancelar)
  const activeOrders = useMemo(
    () => pedidos.filter((p) => p.estado !== 'entregado' && p.estado !== 'cancelado'),
    [pedidos]
  );

  // Categorías disponibles para el filtro (config + pedidos pendientes)
  const allFilterCategories = useMemo(() => {
    const set = new Set(configCategorias);
    activeOrders.forEach((p) => {
      normalizeStringArray(p.categoria).forEach((c) => set.add(c));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [configCategorias, activeOrders]);

  // Pre-seleccionar IDs si el modal se abrió desde un pedido específico (solo si sigue sin entregar)
  useEffect(() => {
    if (!isOpen) return;
    if (Array.isArray(initialSelectedIds) && initialSelectedIds.length > 0) {
      const next = {};
      initialSelectedIds.forEach((id) => {
        if (id) next[id] = 1;
      });
      setLabelCounts(next);
      setActiveTab('orders');
    }
  }, [isOpen, initialSelectedIds]);

  // Inicializar fecha fresca al abrir y reiniciar candados al cerrar
  useEffect(() => {
    if (isOpen) {
      setNowTimestamp(Date.now());
      setVitrinaFecha(getDefaultDateTimeLocal());
    } else {
      vitrinaDefaultsAppliedRef.current = {
        categoria: false,
        tamano: false,
        sabor: false,
      };
      setVitrinaCategorias([]);
      setCustomCategoriaInput('');
      setVitrinaTamanos([]);
      setCustomTamanoInput('');
      setVitrinaSabores([]);
      setCustomSaborInput('');
      setVitrinaPrefijo('');
      setPrefijoEditadoManual(false);
    }
  }, [isOpen]);

  // Actualizar reloj cada 10s mientras está abierta la pestaña de Lote de Vitrina
  useEffect(() => {
    if (!isOpen || activeTab !== 'vitrina') return;
    setNowTimestamp(Date.now());
    const interval = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 10000);
    return () => clearInterval(interval);
  }, [isOpen, activeTab]);

  // Fecha y hora separadas para CustomDatePicker + CustomTimePicker con validación en vivo
  const vitrinaDatePart = vitrinaFecha ? vitrinaFecha.split('T')[0] : '';
  const vitrinaTimePart =
    vitrinaFecha && vitrinaFecha.includes('T')
      ? vitrinaFecha.split('T')[1].substring(0, 5)
      : '';

  const minVitrinaDate = useMemo(() => {
    const d = new Date(nowTimestamp);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [nowTimestamp]);

  const minVitrinaTimeForToday = useMemo(() => {
    const nextMin = new Date(nowTimestamp + 60 * 1000);
    const nextMinDate = `${nextMin.getFullYear()}-${String(nextMin.getMonth() + 1).padStart(2, '0')}-${String(nextMin.getDate()).padStart(2, '0')}`;
    if (nextMinDate !== minVitrinaDate) return '23:59';
    return `${String(nextMin.getHours()).padStart(2, '0')}:${String(nextMin.getMinutes()).padStart(2, '0')}`;
  }, [nowTimestamp, minVitrinaDate]);

  const isVitrinaFechaInvalida = useMemo(() => {
    if (!vitrinaDatePart || !vitrinaTimePart) return true;
    const parsed = new Date(`${vitrinaDatePart}T${vitrinaTimePart}`);
    if (isNaN(parsed.getTime())) return true;
    return parsed.getTime() <= nowTimestamp;
  }, [vitrinaDatePart, vitrinaTimePart, nowTimestamp]);

  const isVitrinaDateInvalid = !vitrinaDatePart || vitrinaDatePart < minVitrinaDate;
  const isVitrinaTimeInvalid =
    !vitrinaTimePart || (vitrinaDatePart === minVitrinaDate && isVitrinaFechaInvalida);

  const handleVitrinaDateChange = (nextDate) => {
    setVitrinaFecha(nextDate ? `${nextDate}T${vitrinaTimePart || '12:00'}` : '');
  };

  const handleVitrinaTimeChange = (nextTime) => {
    setVitrinaFecha(
      vitrinaDatePart && nextTime
        ? `${vitrinaDatePart}T${nextTime}`
        : vitrinaDatePart
          ? `${vitrinaDatePart}T`
          : ''
    );
  };

  // Aplicar valores por defecto de Configuración (Categoría, Tamaño y Sabor) sin sobreescribir si el usuario borra o edita
  useEffect(() => {
    if (!isOpen) return;

    if (!vitrinaDefaultsAppliedRef.current.categoria) {
      const catDefaultObj = Array.isArray(config?.categorias)
        ? config.categorias.find((c) => typeof c === 'object' && c?.isDefault)
        : null;
      const catDefecto = catDefaultObj?.nombre || configCategorias[0] || '';
      if (catDefecto) {
        setVitrinaCategorias([catDefecto]);
        vitrinaDefaultsAppliedRef.current.categoria = true;
      }
    }

    if (!vitrinaDefaultsAppliedRef.current.tamano) {
      const tamDefaultObj = Array.isArray(config?.tamanos)
        ? config.tamanos.find((t) => typeof t === 'object' && t?.isDefault)
        : null;
      const tamanoDefecto = config?.defaultTamano || tamDefaultObj?.nombre || '';
      if (tamanoDefecto) {
        setVitrinaTamanos([tamanoDefecto]);
        vitrinaDefaultsAppliedRef.current.tamano = true;
      }
    }

    if (!vitrinaDefaultsAppliedRef.current.sabor) {
      const sabDefaultObj = Array.isArray(config?.sabores)
        ? config.sabores.find((s) => typeof s === 'object' && s?.isDefault)
        : null;
      const saborDefecto = config?.defaultSabor || sabDefaultObj?.nombre || '';
      if (saborDefecto) {
        setVitrinaSabores([saborDefecto]);
        vitrinaDefaultsAppliedRef.current.sabor = true;
      }
    }
  }, [isOpen, config, configCategorias]);

  // Sincronizar automáticamente el nombre base mientras no se haya editado manualmente
  useEffect(() => {
    if (prefijoEditadoManual) return;
    const catPrincipal = vitrinaCategorias[0] || customCategoriaInput.trim();
    setVitrinaPrefijo(catPrincipal ? `Vitrina · ${catPrincipal}` : '');
  }, [vitrinaCategorias, customCategoriaInput, prefijoEditadoManual]);

  const activeOrdersById = useMemo(() => {
    const map = {};
    activeOrders.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [activeOrders]);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const tomorrowKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalDateKey(d);
  }, []);

  // Pedidos filtrados en Pestaña 1 (SIEMPRE únicamente sin entregar ni cancelar)
  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase().replace(/'/g, '-');
    return activeOrders
      .map((pedido) => ({ pedido, meta: extractOrderLabelMeta(pedido) }))
      .filter(({ pedido, meta }) => {
        if (originFilter === 'ENCARGO' && meta.isVitrina) return false;
        if (originFilter === 'VITRINA' && !meta.isVitrina) return false;

        if (selectedCategory !== 'ALL') {
          const matchCat = meta.categorias.some(
            (c) => c.toLowerCase() === selectedCategory.toLowerCase()
          );
          if (!matchCat) return false;
        }

        if (dateFilter === 'TODAY' && meta.fechaEntregaKey !== todayKey) return false;
        if (dateFilter === 'TOMORROW' && meta.fechaEntregaKey !== tomorrowKey) return false;
        if (dateFilter === 'CUSTOM' && customDate && meta.fechaEntregaKey !== customDate) {
          return false;
        }

        if (q) {
          const haystack = [
            meta.id,
            meta.cliente,
            meta.categoriaText,
            meta.tamanoText,
            meta.saboresText,
            pedido?.descripcion || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      });
  }, [
    activeOrders,
    searchTerm,
    selectedCategory,
    originFilter,
    dateFilter,
    customDate,
    todayKey,
    tomorrowKey,
  ]);

  // Sobrantes de vitrina activos sin abonos (para cierre rápido)
  const sobrantesVitrina = useMemo(() => {
    return activeOrders
      .map((pedido) => ({ pedido, meta: extractOrderLabelMeta(pedido) }))
      .filter(({ meta }) => meta.isVitrina && meta.totalPagado <= 0.009);
  }, [activeOrders]);

  // Cola de impresión resuelta (descarta automáticamente pedidos que se entreguen o cancelen en vivo)
  const resolvedQueue = useMemo(() => {
    const list = [];
    Object.entries(labelCounts).forEach(([pedidoId, rawQty]) => {
      const qty = Number(rawQty) || 0;
      if (qty <= 0) return;
      const pedido = activeOrdersById[pedidoId];
      if (!pedido) return;
      list.push({ pedido, qty });
    });
    return list;
  }, [labelCounts, activeOrdersById]);

  const totalLabelsSelected = useMemo(
    () => resolvedQueue.reduce((acc, item) => acc + item.qty, 0),
    [resolvedQueue]
  );

  const currentPreset = PASTELERIA_LABEL_PRESETS[presetKey];
  const labelsPerPage = currentPreset.cols * currentPreset.rows;
  const totalPages = totalLabelsSelected > 0 ? Math.ceil(totalLabelsSelected / labelsPerPage) : 0;

  // Vista previa en vivo para Pestaña 2 (Vitrina)
  const vitrinaPreviewMeta = useMemo(() => {
    const precioNum = parseFloat(vitrinaPrecio) || 0;
    const pendingCat = customCategoriaInput.trim();
    const previewCats =
      pendingCat && !vitrinaCategorias.some((c) => c.toLowerCase() === pendingCat.toLowerCase())
        ? [...vitrinaCategorias, pendingCat]
        : vitrinaCategorias;

    const effectiveCats = previewCats.length > 0 ? previewCats : ['Vitrina'];
    const baseName = (vitrinaPrefijo || `Vitrina · ${effectiveCats[0]}`).trim();
    const parsedPreviewDate =
      vitrinaDatePart && vitrinaTimePart
        ? new Date(`${vitrinaDatePart}T${vitrinaTimePart}`)
        : null;
    const safeFechaIso =
      parsedPreviewDate && !isNaN(parsedPreviewDate.getTime())
        ? parsedPreviewDate.toISOString()
        : new Date().toISOString();

    return extractOrderLabelMeta({
      id: 'PED-VISTA001',
      cliente: `${baseName} #01`,
      categoria: effectiveCats,
      porciones: vitrinaTamanos,
      saborPan: vitrinaSabores,
      costoTotal: precioNum,
      fechaEntrega: safeFechaIso,
      abonos: [],
      tipoPedido: 'VITRINA',
    });
  }, [
    vitrinaCategorias,
    customCategoriaInput,
    vitrinaPrefijo,
    vitrinaTamanos,
    vitrinaSabores,
    vitrinaPrecio,
    vitrinaDatePart,
    vitrinaTimePart,
  ]);

  // ==========================================
  // ⚡ ACCIONES DE SELECCIÓN (PESTAÑA 1)
  // ==========================================
  const toggleOrderSelection = (pedidoId) => {
    setLabelCounts((prev) => {
      const current = Number(prev[pedidoId]) || 0;
      if (current > 0) {
        const next = { ...prev };
        delete next[pedidoId];
        return next;
      }
      return { ...prev, [pedidoId]: 1 };
    });
  };

  const adjustOrderQty = (pedidoId, delta) => {
    setLabelCounts((prev) => {
      const nextQty = Math.max(0, Math.min(200, (Number(prev[pedidoId]) || 0) + delta));
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[pedidoId];
        return next;
      }
      return { ...prev, [pedidoId]: nextQty };
    });
  };

  const setOrderQty = (pedidoId, rawQty) => {
    const parsed = Math.max(0, Math.min(200, parseInt(rawQty, 10) || 0));
    setLabelCounts((prev) => {
      if (parsed <= 0) {
        const next = { ...prev };
        delete next[pedidoId];
        return next;
      }
      return { ...prev, [pedidoId]: parsed };
    });
  };

  const handleSelectAllVisible = () => {
    setLabelCounts((prev) => {
      const next = { ...prev };
      filteredOrders.forEach(({ pedido }) => {
        if (!next[pedido.id] || next[pedido.id] <= 0) next[pedido.id] = 1;
      });
      return next;
    });
  };

  const handleClearSelection = () => setLabelCounts({});

  // ==========================================
  // 📄 DESCARGAR PDF DE LA COLA (PESTAÑA 1)
  // ==========================================
  const handleDownloadQueuePdf = async () => {
    if (isGeneratingPdf) return;
    if (totalLabelsSelected === 0) {
      showToast?.('Selecciona al menos un pedido antes de descargar', 'warning');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const { totalLabels, totalPages: pages } = await downloadPasteleriaLabelsPdf(resolvedQueue, {
        presetKey,
        labelTheme,
        showPrice,
        showPaymentStatus,
        showCutGuides,
        filePrefix: 'Etiquetas-Pedidos-Lya',
      });

      const printedIds = resolvedQueue.map((item) => item.pedido.id);
      try {
        await marcarEtiquetasImpresasReal(printedIds);
        await onOrdersChanged?.();
      } catch (markErr) {
        console.warn('PDF descargado pero no se pudo marcar etiquetaImpresa:', markErr);
      }

      showToast?.(
        `PDF descargado (${totalLabels} etiqueta${totalLabels !== 1 ? 's' : ''} en ${pages} hoja${pages > 1 ? 's' : ''} Carta)`,
        'success'
      );
    } catch (error) {
      console.error('Error al generar PDF de pastelería:', error);
      showToast?.('Error al generar el PDF de etiquetas', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // ==========================================
  // 🏪 ACCIONES DE LOTE DE VITRINA (PESTAÑA 2)
  // ==========================================
  const toggleChip = (setList, value, fieldKey) => {
    if (fieldKey) {
      vitrinaDefaultsAppliedRef.current[fieldKey] = true;
    }
    setList((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const addCustomChip = (value, setInput, list, setList, fieldKey) => {
    const clean = String(value || '').trim();
    if (!clean) return;
    if (fieldKey) {
      vitrinaDefaultsAppliedRef.current[fieldKey] = true;
    }
    const alreadyExists = list.some((item) => item.toLowerCase() === clean.toLowerCase());
    if (!alreadyExists) {
      setList((prev) => [...prev, clean]);
    }
    setInput('');
  };

  const handleCreateVitrinaBatch = async (mode) => {
    if (isCreatingLote) return;

    // Validación exacta al instante del clic (bloquea crear y descargar si ya pasó el tiempo)
    if (!vitrinaDatePart || !vitrinaTimePart) {
      showToast?.('Selecciona una fecha y hora de venta / entrega', 'warning');
      return;
    }

    const fechaEntregaDate = new Date(`${vitrinaDatePart}T${vitrinaTimePart}`);
    const ahoraExacto = Date.now();
    if (isNaN(fechaEntregaDate.getTime()) || fechaEntregaDate.getTime() <= ahoraExacto) {
      setNowTimestamp(ahoraExacto);
      showToast?.('La fecha y hora de entrega ya pasaron. Elige una fecha y hora futura.', 'warning');
      return;
    }

    const cant = parseInt(vitrinaCantidad, 10);
    if (isNaN(cant) || cant < 1 || cant > 100) {
      showToast?.('La cantidad debe estar entre 1 y 100 piezas', 'warning');
      return;
    }

    const precio = parseFloat(vitrinaPrecio);
    if (isNaN(precio) || precio <= 0) {
      showToast?.('Ingresa un precio unitario mayor a $0', 'warning');
      return;
    }

    // Incluye automáticamente cualquier texto pendiente en los inputs si el usuario no presionó "Agregar"
    const pendingCat = customCategoriaInput.trim();
    const categoriasFinales =
      pendingCat && !vitrinaCategorias.some((c) => c.toLowerCase() === pendingCat.toLowerCase())
        ? [...vitrinaCategorias, pendingCat]
        : [...vitrinaCategorias];

    if (categoriasFinales.length === 0) {
      showToast?.('Selecciona o agrega al menos una categoría', 'warning');
      return;
    }

    const pendingTam = customTamanoInput.trim();
    const tamanosFinales =
      pendingTam && !vitrinaTamanos.some((t) => t.toLowerCase() === pendingTam.toLowerCase())
        ? [...vitrinaTamanos, pendingTam]
        : [...vitrinaTamanos];

    const pendingSab = customSaborInput.trim();
    const saboresFinales =
      pendingSab && !vitrinaSabores.some((s) => s.toLowerCase() === pendingSab.toLowerCase())
        ? [...vitrinaSabores, pendingSab]
        : [...vitrinaSabores];

    const catPrincipal = categoriasFinales[0];
    const prefijoFinal = String(vitrinaPrefijo || '').trim() || `Vitrina · ${catPrincipal}`;

    setIsCreatingLote(true);
    setCreatingMode(mode);

    try {
      const fechaIso = fechaEntregaDate.toISOString();

      const res = await crearLoteVitrinaReal({
        cantidad: cant,
        prefijoNombre: prefijoFinal,
        categoria: categoriasFinales,
        porciones: tamanosFinales,
        saborPan: saboresFinales,
        costoTotal: precio,
        fechaEntrega: fechaIso,
        descripcion: vitrinaDescripcion.trim(),
        marcarImpresas: mode === 'pdf',
      });

      const creados = Array.isArray(res?.data) ? res.data : [];
      await onOrdersChanged?.();

      if (mode === 'pdf') {
        const itemsPdf = creados.map((p) => ({ pedido: p, qty: 1 }));
        const { totalLabels, totalPages: pages } = await downloadPasteleriaLabelsPdf(itemsPdf, {
          presetKey,
          labelTheme,
          showPrice,
          showPaymentStatus,
          showCutGuides,
          filePrefix: `Etiquetas-Vitrina-${catPrincipal.replace(/\s+/g, '')}`,
        });
        showToast?.(
          `Se crearon ${creados.length} pedidos de vitrina y se descargó el PDF (${totalLabels} etiquetas · ${pages} hoja${pages > 1 ? 's' : ''})`,
          'success'
        );
      } else {
        setLabelCounts((prev) => {
          const next = { ...prev };
          creados.forEach((p) => {
            next[p.id] = 1;
          });
          return next;
        });
        showToast?.(
          `${creados.length} pedidos de vitrina creados y agregados a la cola de impresión`,
          'success'
        );
      }
    } catch (error) {
      console.error('Error creando lote de vitrina:', error);
      const msg = error?.response?.data?.message || 'Error al crear el lote de vitrina';
      showToast?.(msg, 'error');
    } finally {
      setIsCreatingLote(false);
      setCreatingMode(null);
    }
  };

  const handleConfirmCancelSobrantes = async () => {
    if (isCancellingSobrantes || sobrantesVitrina.length === 0) return;
    setIsCancellingSobrantes(true);
    try {
      const ids = sobrantesVitrina.map(({ pedido }) => pedido.id);
      const res = await cancelarSobrantesVitrinaReal({
        ids,
        motivoCancelacion: 'Sobrante de vitrina no vendido',
      });

      await onOrdersChanged?.();
      setLabelCounts((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });

      const count = res?.count ?? ids.length;
      showToast?.(`Se cancelaron ${count} sobrante${count !== 1 ? 's' : ''} de vitrina`, 'success');
      setShowCancelSobrantesConfirm(false);
    } catch (error) {
      console.error('Error al cancelar sobrantes:', error);
      showToast?.('No se pudieron cancelar los sobrantes de vitrina', 'error');
    } finally {
      setIsCancellingSobrantes(false);
    }
  };

  // Barra reutilizable de Configuración de Hoja Carta (idéntica a Cafetería)
  const renderSheetConfigBar = () => (
    <div className="px-5 sm:px-6 md:px-8 py-3 bg-white dark:bg-gray-900 lya:bg-lya-surface border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Grid3X3 size={14} className="text-gray-400 shrink-0" />
          <div className="flex flex-wrap bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
            {Object.values(PASTELERIA_LABEL_PRESETS).map((preset) => (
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
            checked={showPrice}
            onChange={(e) => setShowPrice(e.target.checked)}
            className="accent-orange-500 w-4 h-4 rounded"
          />
          <span>Mostrar precio en etiqueta</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showPaymentStatus}
            onChange={(e) => setShowPaymentStatus(e.target.checked)}
            className="accent-orange-500 w-4 h-4 rounded"
          />
          <span>Mostrar estado (PAGADO / RESTA)</span>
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
  );

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[80] flex items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg w-full max-w-5xl rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col h-[92vh] border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 relative"
      >
        {/* 1. HEADER (HOMOLOGADO CON CAFETERÍA) */}
        <div className="p-5 sm:p-6 md:px-8 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/40 flex flex-col lg:flex-row justify-between lg:items-center gap-4 bg-white dark:bg-gray-900 lya:bg-lya-surface shrink-0 relative">
          <div className="flex items-center gap-3.5 min-w-0 pr-12 lg:pr-0">
            <div className="bg-violet-100 dark:bg-violet-900/30 lya:bg-lya-primary/20 text-violet-600 dark:text-violet-400 lya:text-lya-primary p-3 rounded-2xl border border-violet-200/60 dark:border-violet-800/40 lya:border-lya-primary/30 shrink-0">
              <ScanBarcode size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text tracking-tight leading-tight">
                Etiquetas de Pedidos y Vitrina
              </h2>
              <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 leading-snug">
                Imprime pegatinas con código de barras en Hoja Carta o genera lotes adelantados
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex flex-1 sm:flex-initial bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-2xl border border-gray-200/80 dark:border-gray-700 lya:border-lya-border/40">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all outline-none ${
                  activeTab === 'orders'
                    ? 'bg-white dark:bg-gray-900 lya:bg-lya-surface text-orange-600 dark:text-orange-400 lya:text-lya-primary shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:text-gray-800 dark:md:hover:text-white'
                }`}
              >
                <Printer size={16} />
                <span>Etiquetas Carta</span>
                {totalLabelsSelected > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-orange-500 lya:bg-lya-primary text-white">
                    {totalLabelsSelected}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('vitrina')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all outline-none ${
                  activeTab === 'vitrina'
                    ? 'bg-white dark:bg-gray-900 lya:bg-lya-surface text-violet-600 dark:text-violet-400 lya:text-lya-primary shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:text-gray-800 dark:md:hover:text-white'
                }`}
              >
                <PackagePlus size={16} />
                <span>Lote de Vitrina</span>
                {sobrantesVitrina.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300">
                    {sobrantesVitrina.length}
                  </span>
                )}
              </button>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onClose}
              className="absolute top-5 right-5 lg:relative lg:top-auto lg:right-auto p-2.5 sm:p-3 bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-border/30 lya:md:hover:bg-lya-border/50 text-gray-600 dark:text-gray-400 lya:text-lya-text/60 rounded-xl transition-colors outline-none shrink-0"
            >
              <X size={20} />
            </motion.button>
          </div>
        </div>

        {/* ============================================================
            PESTAÑA 1: ETIQUETAS DE PEDIDOS SIN ENTREGAR
            Orden exacto: Buscador/Filtros -> Config Hoja Carta -> Tarjetas
           ============================================================ */}
        {activeTab === 'orders' && (
          <>
            {/* 2. BARRA DE BÚSQUEDA Y FILTROS (ARRIBA, IGUAL QUE CAFETERÍA) */}
            <div className="relative z-30 px-5 sm:px-6 md:px-8 py-3.5 bg-gray-50/90 dark:bg-gray-950/90 lya:bg-lya-bg border-b border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
              {/* Fila 1: Buscador + Categoría */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 lya:text-lya-text/40" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchTerm.trim()) {
                        e.preventDefault();
                        const clean = searchTerm.trim().replace(/'/g, '-');
                        if (clean !== searchTerm) setSearchTerm(clean);
                      }
                    }}
                    placeholder="Buscar o escanear folio PED-, cliente, sabor..."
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
                  value={selectedCategory}
                  onChange={setSelectedCategory}
                  icon={Tag}
                  className="sm:w-60 shrink-0"
                  options={[
                    { value: 'ALL', label: 'Todas las categorías' },
                    ...allFilterCategories.map((cat) => ({ value: cat, label: cat })),
                  ]}
                />
              </div>

              {/* Fila 2: Filtros limpios (Origen + Fecha) a la izquierda, Marcar todos + Limpiar a la derecha */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mr-1">
                    {filteredOrders.length} pedido{filteredOrders.length !== 1 ? 's' : ''} por entregar
                  </span>

                  <div className="flex bg-white dark:bg-gray-900 lya:bg-lya-surface p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 gap-0.5">
                    {[
                      { id: 'ALL', label: 'Todos' },
                      { id: 'ENCARGO', label: 'Encargos' },
                      { id: 'VITRINA', label: 'Vitrina' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOriginFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${
                          originFilter === opt.id
                            ? 'bg-orange-500 lya:bg-lya-primary text-white shadow-sm'
                            : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center bg-white dark:bg-gray-900 lya:bg-lya-surface p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 gap-0.5">
                    {[
                      { id: 'ALL', label: 'Cualquier fecha' },
                      { id: 'TODAY', label: 'Hoy' },
                      { id: 'TOMORROW', label: 'Mañana' },
                      { id: 'CUSTOM', label: 'Elegir día' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDateFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${
                          dateFilter === opt.id
                            ? 'bg-violet-500 lya:bg-lya-secondary text-white shadow-sm'
                            : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {dateFilter === 'CUSTOM' && (
                    <CustomDatePicker
                      value={customDate}
                      onChange={(val) => setCustomDate(val)}
                      align="left"
                      showTodayButton={true}
                      allowClear={false}
                      className="w-36"
                      buttonClassName="!py-1.5 !px-2.5 !text-xs !rounded-xl !bg-white dark:!bg-gray-900 lya:!bg-lya-surface !border-gray-200 dark:!border-gray-700 lya:!border-lya-border/40"
                    />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllVisible}
                    disabled={filteredOrders.length === 0}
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

            {/* 3. CONFIGURACIÓN DE HOJA CARTA (DEBAJO DEL BUSCADOR, IGUAL QUE CAFETERÍA) */}
            {renderSheetConfigBar()}

            {/* 4. CUADRÍCULA DE PEDIDOS SIN ENTREGAR */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
              {filteredOrders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Tag size={52} className="text-gray-300 dark:text-gray-700 mb-3" />
                  <h3 className="text-base font-black text-gray-700 dark:text-gray-200 lya:text-lya-text">
                    No hay pedidos por entregar con ese filtro
                  </h3>
                  <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mt-1 max-w-md">
                    Ajusta la categoría o fecha, o crea un lote de producción libre en la pestaña <strong className="font-black">Lote de Vitrina</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vitrina')}
                    className="mt-4 px-5 py-2.5 rounded-xl bg-orange-500 lya:bg-lya-primary text-white font-black text-xs shadow-md flex items-center gap-1.5"
                  >
                    <PackagePlus size={15} />
                    <span>Crear Lote de Vitrina</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-6">
                  {filteredOrders.map(({ pedido, meta }) => {
                    const qty = Number(labelCounts[pedido.id]) || 0;
                    const isSelected = qty > 0;

                    return (
                      <div
                        key={pedido.id}
                        className={`rounded-3xl p-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-2 transition-all flex flex-col gap-3 shadow-sm ${
                          isSelected
                            ? 'border-orange-500 dark:border-orange-500 lya:border-lya-primary shadow-orange-500/10'
                            : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30'
                        }`}
                      >
                        {/* Cabecera de tarjeta */}
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleOrderSelection(pedido.id)}
                            className="flex items-center gap-2 min-w-0 text-left outline-none"
                          >
                            {isSelected ? (
                              <CheckSquare size={18} className="text-orange-500 lya:text-lya-primary shrink-0" />
                            ) : (
                              <Square size={18} className="text-gray-300 dark:text-gray-600 shrink-0" />
                            )}
                            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 truncate flex items-center gap-1">
                              <Clock size={11} className="shrink-0" />
                              {meta.fechaEntregaText || 'Sin fecha'}
                            </span>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {meta.etiquetaImpresa && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5"
                                title="Esta etiqueta ya fue descargada/impresa anteriormente"
                              >
                                <CheckCircle2 size={10} /> Impresa
                              </span>
                            )}
                            {isSelected && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400">
                                x{qty}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Vista previa real de la etiqueta */}
                        <PasteleriaLabelVisualCard
                          meta={meta}
                          isLya={labelTheme === 'lya'}
                          showPrice={showPrice}
                          showPaymentStatus={showPaymentStatus}
                          showCutGuides={showCutGuides}
                          barcodeHeight={30}
                          onClick={() => toggleOrderSelection(pedido.id)}
                        />

                        {/* Controles de copias */}
                        <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustOrderQty(pedido.id, -1)}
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
                              onChange={(e) => setOrderQty(pedido.id, e.target.value)}
                              className="w-14 h-8 text-center rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 font-black text-sm text-gray-800 dark:text-white lya:text-lya-text outline-none focus:border-orange-500"
                            />
                            <button
                              type="button"
                              onClick={() => adjustOrderQty(pedido.id, 1)}
                              className="w-8 h-8 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white flex items-center justify-center transition-colors active:scale-90"
                            >
                              <Plus size={14} strokeWidth={2.5} />
                            </button>
                          </div>

                          <span
                            className={`text-[10px] font-black uppercase px-2 py-1 rounded-lg ${
                              meta.isVitrina
                                ? 'bg-amber-50 dark:bg-amber-900/25 text-amber-700 dark:text-amber-300'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                            }`}
                          >
                            {meta.isVitrina ? 'Vitrina' : 'Encargo'}
                          </span>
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
                      {totalLabelsSelected} etiqueta{totalLabelsSelected !== 1 ? 's' : ''}
                    </strong>
                    <span>({resolvedQueue.length} pedido{resolvedQueue.length !== 1 ? 's' : ''}) ·</span>
                    <strong className="font-black">
                      {totalPages} hoja{totalPages !== 1 ? 's' : ''} Carta
                    </strong>
                    <span>({currentPreset.shortLabel})</span>
                  </span>
                ) : (
                  <span className="text-gray-400 dark:text-gray-500">
                    Marca los pedidos que deseas etiquetar para armar tu PDF en Hoja Carta.
                  </span>
                )}
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={isGeneratingPdf || totalLabelsSelected === 0}
                onClick={handleDownloadQueuePdf}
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
          </>
        )}

        {/* ============================================================
            PESTAÑA 2: GENERAR LOTE DE VITRINA (PEDIDOS ADELANTADOS)
           ============================================================ */}
        {activeTab === 'vitrina' && (
          <>
            {renderSheetConfigBar()}

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
              <div className="max-w-4xl mx-auto space-y-5 pb-6">
                {/* Banner explicativo + botón de cierre de sobrantes */}
                <div className="p-4 rounded-3xl bg-amber-50/90 dark:bg-amber-950/30 lya:bg-lya-primary/10 border border-amber-200/80 dark:border-amber-800/40 lya:border-lya-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                      <Store size={20} />
                    </div>
                    <div className="text-xs font-bold text-amber-900 dark:text-amber-200 lya:text-lya-text leading-relaxed">
                      <p className="font-black text-sm mb-0.5">Producción libre / Pedidos adelantados</p>
                      <p className="opacity-85">
                        Cada pieza se registra como un pedido independiente de tipo <strong>VITRINA</strong> con folio y nombre correlativo único (ej. <em>#01, #02...</em>). Al escanear la caja, podrás cobrar y entregar al instante.
                      </p>
                    </div>
                  </div>

                  {sobrantesVitrina.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCancelSobrantesConfirm(true)}
                      className="px-4 py-2.5 rounded-2xl bg-red-500 md:hover:bg-red-600 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm shrink-0 active:scale-95 transition-all"
                    >
                      <Trash2 size={14} />
                      <span>Cancelar {sobrantesVitrina.length} sobrante{sobrantesVitrina.length !== 1 ? 's' : ''}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* FORMULARIO DEL LOTE */}
                  <div className="lg:col-span-7 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-5 sm:p-6 border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 space-y-5 shadow-sm">
                    {/* 1. Categoría (Multi-selección igual que Tamaño y Sabores) */}
                    <div>
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-2">
1. Categoría *
                      </label>
                      {configCategorias.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {configCategorias.map((cat) => {
                            const active = vitrinaCategorias.includes(cat);
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => toggleChip(setVitrinaCategorias, cat, 'categoria')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all active:scale-95 ${
                                  active
                                    ? 'bg-orange-500 lya:bg-lya-primary text-white border-transparent shadow-sm'
                                    : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700'
                                }`}
                              >
                                {cat}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customCategoriaInput}
                          onChange={(e) => setCustomCategoriaInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addCustomChip(
                                customCategoriaInput,
                                setCustomCategoriaInput,
                                vitrinaCategorias,
                                setVitrinaCategorias,
                                'categoria'
                              );
                            }
                          }}
                          placeholder="Agregar otra categoría (ej. Rosca, Pastel, Postre)..."
                          className="flex-1 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-white lya:text-lya-text outline-none focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            addCustomChip(
                              customCategoriaInput,
                              setCustomCategoriaInput,
                              vitrinaCategorias,
                              setVitrinaCategorias,
                              'categoria'
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-gray-200/80 dark:bg-gray-700 text-xs font-black text-gray-700 dark:text-gray-100 active:scale-95"
                        >
                          Agregar
                        </button>
                      </div>
                      {vitrinaCategorias.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {vitrinaCategorias.map((c) => (
                            <span
                              key={c}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 text-[11px] font-black"
                            >
                              {c}
                              <button type="button" onClick={() => toggleChip(setVitrinaCategorias, c, 'categoria')}>
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2. Tamaño / Porciones */}
                    <div>
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-2">
2. Tamaño / Porciones
                      </label>
                      {configTamanos.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {configTamanos.map((tam) => {
                            const active = vitrinaTamanos.includes(tam);
                            return (
                              <button
                                key={tam}
                                type="button"
                                onClick={() => toggleChip(setVitrinaTamanos, tam, 'tamano')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all active:scale-95 ${
                                  active
                                    ? 'bg-violet-500 lya:bg-lya-secondary text-white border-transparent shadow-sm'
                                    : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700'
                                }`}
                              >
                                {tam}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customTamanoInput}
                          onChange={(e) => setCustomTamanoInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addCustomChip(
                                customTamanoInput,
                                setCustomTamanoInput,
                                vitrinaTamanos,
                                setVitrinaTamanos,
                                'tamano'
                              );
                            }
                          }}
                          placeholder="Agregar otro tamaño (ej. Grande, Mediana)..."
                          className="flex-1 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-white outline-none focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            addCustomChip(
                              customTamanoInput,
                              setCustomTamanoInput,
                              vitrinaTamanos,
                              setVitrinaTamanos,
                              'tamano'
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-gray-200/80 dark:bg-gray-700 text-xs font-black text-gray-700 dark:text-gray-100 active:scale-95"
                        >
                          Agregar
                        </button>
                      </div>
                      {vitrinaTamanos.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {vitrinaTamanos.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[11px] font-black"
                            >
                              {t}
                              <button type="button" onClick={() => toggleChip(setVitrinaTamanos, t, 'tamano')}>
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 3. Sabores */}
                    <div>
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-2">
3. Sabores / Relleno
                      </label>
                      {configSabores.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {configSabores.map((sab) => {
                            const active = vitrinaSabores.includes(sab);
                            return (
                              <button
                                key={sab}
                                type="button"
                                onClick={() => toggleChip(setVitrinaSabores, sab, 'sabor')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all active:scale-95 ${
                                  active
                                    ? 'bg-orange-500 lya:bg-lya-primary text-white border-transparent shadow-sm'
                                    : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700'
                                }`}
                              >
                                {sab}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customSaborInput}
                          onChange={(e) => setCustomSaborInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addCustomChip(
                                customSaborInput,
                                setCustomSaborInput,
                                vitrinaSabores,
                                setVitrinaSabores,
                                'sabor'
                              );
                            }
                          }}
                          placeholder="Agregar otro sabor (ej. Queso crema, Nutella, Tradicional)..."
                          className="flex-1 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-white outline-none focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            addCustomChip(
                              customSaborInput,
                              setCustomSaborInput,
                              vitrinaSabores,
                              setVitrinaSabores,
                              'sabor'
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-gray-200/80 dark:bg-gray-700 text-xs font-black text-gray-700 dark:text-gray-100 active:scale-95"
                        >
                          Agregar
                        </button>
                      </div>
                      {vitrinaSabores.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {vitrinaSabores.map((s) => (
                            <span
                              key={s}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 text-[11px] font-black"
                            >
                              {s}
                              <button type="button" onClick={() => toggleChip(setVitrinaSabores, s, 'sabor')}>
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 4. Precio unitario + Cantidad de piezas */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-1.5">
4. Precio unitario ($) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vitrinaPrecio}
                          onChange={(e) => setVitrinaPrecio(e.target.value)}
                          placeholder="Ej: 350.00"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-base font-black text-gray-800 dark:text-white outline-none focus:border-orange-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-1.5">
5. Cantidad de piezas (1-100) *
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setVitrinaCantidad((c) => Math.max(1, (parseInt(c, 10) || 1) - 1))}
                            className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-700 dark:text-gray-200 active:scale-90"
                          >
                            <Minus size={15} strokeWidth={2.5} />
                          </button>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={vitrinaCantidad}
                            onChange={(e) => setVitrinaCantidad(e.target.value)}
                            className="flex-1 h-10 text-center rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-base font-black text-gray-800 dark:text-white outline-none focus:border-orange-500"
                          />
                          <button
                            type="button"
                            onClick={() => setVitrinaCantidad((c) => Math.min(100, (parseInt(c, 10) || 0) + 1))}
                            className="w-10 h-10 rounded-xl bg-orange-500 lya:bg-lya-primary text-white flex items-center justify-center active:scale-90"
                          >
                            <Plus size={15} strokeWidth={2.5} />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {[5, 10, 18, 24].map((presetQty) => (
                            <button
                              key={presetQty}
                              type="button"
                              onClick={() => setVitrinaCantidad(presetQty)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                                Number(vitrinaCantidad) === presetQty
                                  ? 'bg-orange-500 text-white'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                              }`}
                            >
                              {presetQty} pzas
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 5. Prefijo de nombre */}
                    <div>
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-1.5">
                        Nombre base (se numera #01, #02...)
                      </label>
                      <input
                        type="text"
                        value={vitrinaPrefijo}
                        onChange={(e) => {
                          setPrefijoEditadoManual(true);
                          setVitrinaPrefijo(e.target.value);
                        }}
                        placeholder="Ej: Vitrina · Rosca"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-xs sm:text-sm font-bold text-gray-800 dark:text-white outline-none focus:border-orange-500"
                      />
                    </div>

                    {/* 6. Fecha + Hora de venta / entrega con CustomDatePicker y CustomTimePicker */}
                    <div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text flex items-center gap-1 mb-1.5">
                            <Calendar size={12} /> Fecha de venta / entrega *
                          </label>
                          <CustomDatePicker
                            value={vitrinaDatePart}
                            min={minVitrinaDate}
                            onChange={handleVitrinaDateChange}
                            disabled={isCreatingLote}
                            align="left"
                            showTodayButton={true}
                            allowClear={false}
                            className="w-full"
                            buttonClassName={`!py-2.5 !px-3.5 !text-xs !bg-gray-50 dark:!bg-gray-800 lya:!bg-lya-bg ${
                              isVitrinaDateInvalid
                                ? '!border-red-500 ring-2 ring-red-500/20'
                                : '!border-gray-200 dark:!border-gray-700 lya:!border-lya-border/40'
                            }`}
                          />
                        </div>

                        <div>
                          <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text flex items-center gap-1 mb-1.5">
                            <Clock size={12} /> Hora de entrega *
                          </label>
                          <CustomTimePicker
                            value={vitrinaTimePart}
                            min={vitrinaDatePart === minVitrinaDate ? minVitrinaTimeForToday : ''}
                            onChange={handleVitrinaTimeChange}
                            disabled={isCreatingLote}
                            align="right"
                            allowClear={false}
                            className="w-full"
                            iconClassName={isVitrinaTimeInvalid ? 'text-red-500' : ''}
                            buttonClassName={`!py-2.5 !px-3.5 !text-xs !bg-gray-50 dark:!bg-gray-800 lya:!bg-lya-bg ${
                              isVitrinaTimeInvalid
                                ? '!border-red-500 ring-2 ring-red-500/20'
                                : '!border-gray-200 dark:!border-gray-700 lya:!border-lya-border/40'
                            }`}
                          />
                        </div>
                      </div>

                      {isVitrinaFechaInvalida && (
                        <p className="text-[11px] font-bold text-red-500 mt-1.5 leading-snug">
                          La fecha y hora ya pasaron. Elige una fecha y hora futura.
                        </p>
                      )}
                    </div>

                    {/* Nota opcional */}
                    <div>
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-1.5">
                        Nota / Descripción (opcional)
                      </label>
                      <input
                        type="text"
                        value={vitrinaDescripcion}
                        onChange={(e) => setVitrinaDescripcion(e.target.value)}
                        placeholder="Ej: Con muñequitos tradicionales, glaseado extra..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 text-xs sm:text-sm font-bold text-gray-800 dark:text-white outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>

                  {/* VISTA PREVIA Y ACCIONES DEL LOTE */}
                  <div className="lg:col-span-5 flex flex-col gap-4">
                    <div className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-5 border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 shadow-sm space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-widest text-gray-400">
                          Vista previa (#01 de {Number(vitrinaCantidad) || 0})
                        </span>
                        <span className="text-[11px] font-black text-orange-600 dark:text-orange-400">
                          {currentPreset.shortLabel}
                        </span>
                      </div>

                      <PasteleriaLabelVisualCard
                        meta={vitrinaPreviewMeta}
                        isLya={labelTheme === 'lya'}
                        showPrice={showPrice}
                        showPaymentStatus={showPaymentStatus}
                        showCutGuides={showCutGuides}
                        barcodeHeight={36}
                      />

                      <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/60 lya:bg-lya-bg text-xs font-bold text-gray-600 dark:text-gray-300 space-y-1">
                        <div className="flex justify-between">
                          <span>Pedidos a crear:</span>
                          <strong className="font-black text-gray-900 dark:text-white">
                            {Math.max(0, parseInt(vitrinaCantidad, 10) || 0)} piezas
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Hojas Carta estimadas:</span>
                          <strong className="font-black text-gray-900 dark:text-white">
                            {Math.ceil(Math.max(1, parseInt(vitrinaCantidad, 10) || 1) / labelsPerPage)} hoja
                            {Math.ceil(Math.max(1, parseInt(vitrinaCantidad, 10) || 1) / labelsPerPage) > 1 ? 's' : ''}
                          </strong>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-gray-200/70 dark:border-gray-700">
                          <span>Valor potencial del lote:</span>
                          <strong className="font-black text-orange-600 dark:text-orange-400">
                            ${((parseFloat(vitrinaPrecio) || 0) * Math.max(0, parseInt(vitrinaCantidad, 10) || 0)).toFixed(2)}
                          </strong>
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          disabled={isCreatingLote || isVitrinaFechaInvalida}
                          onClick={() => handleCreateVitrinaBatch('pdf')}
                          className="w-full py-3.5 px-4 rounded-2xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none transition-all"
                        >
                          {isCreatingLote && creatingMode === 'pdf' ? (
                            <>
                              <Loader2 size={17} className="animate-spin" />
                              <span>Creando lote y PDF...</span>
                            </>
                          ) : isVitrinaFechaInvalida ? (
                            <>
                              <AlertTriangle size={17} />
                              <span>Elige una fecha y hora futura</span>
                            </>
                          ) : (
                            <>
                              <FileDown size={17} />
                              <span>Crear lote y descargar PDF</span>
                            </>
                          )}
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          disabled={isCreatingLote || isVitrinaFechaInvalida}
                          onClick={() => handleCreateVitrinaBatch('queue')}
                          className="w-full py-3 px-4 rounded-2xl bg-violet-50 md:hover:bg-violet-100 dark:bg-violet-900/25 dark:md:hover:bg-violet-900/40 lya:bg-lya-secondary/15 text-violet-700 dark:text-violet-300 lya:text-lya-secondary border border-violet-200/70 dark:border-violet-800/50 font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                        >
                          {isCreatingLote && creatingMode === 'queue' ? (
                            <>
                              <Loader2 size={15} className="animate-spin" />
                              <span>Agregando a la cola...</span>
                            </>
                          ) : (
                            <>
                              <Plus size={15} />
                              <span>Crear y agregar a cola (combinar en hoja)</span>
                            </>
                          )}
                        </motion.button>
                      </div>

                      <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 leading-snug text-center">
                        Usa <strong>“agregar a cola”</strong> si quieres juntar varios sabores o tamaños distintos en una misma hoja Carta antes de descargar.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ============================================================
            SUB-MODAL DE CONFIRMACIÓN: CANCELAR SOBRANTES DE VITRINA
           ============================================================ */}
        <AnimatePresence>
          {showCancelSobrantesConfirm && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface w-full max-w-md rounded-[2rem] p-6 shadow-2xl border border-gray-100 dark:border-gray-800 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="p-3 rounded-2xl bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 shrink-0">
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-gray-800 dark:text-white lya:text-lya-text">
                      ¿Cancelar {sobrantesVitrina.length} sobrante{sobrantesVitrina.length !== 1 ? 's' : ''} de vitrina?
                    </h3>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                      Solo se cancelarán los pedidos de <strong>VITRINA</strong> que siguen pendientes y tienen <strong>$0 abonado</strong>. Ningún encargo de cliente ni pedido con dinero recibido será tocado.
                    </p>
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isCancellingSobrantes}
                    onClick={() => setShowCancelSobrantesConfirm(false)}
                    className="flex-1 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-black text-xs sm:text-sm disabled:opacity-50"
                  >
                    Volver
                  </button>
                  <button
                    type="button"
                    disabled={isCancellingSobrantes}
                    onClick={handleConfirmCancelSobrantes}
                    className="flex-1 py-3 rounded-xl bg-red-500 md:hover:bg-red-600 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50 active:scale-95 transition-all"
                  >
                    {isCancellingSobrantes ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Cancelando...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 size={15} />
                        <span>Sí, cancelar sobrantes</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
};