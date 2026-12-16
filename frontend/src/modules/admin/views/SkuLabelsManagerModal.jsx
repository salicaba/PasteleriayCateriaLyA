// frontend/src/modules/admin/views/SkuLabelsManagerModal.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import {
  X, ScanBarcode, Printer, Search, Wand2, Save, Check, Loader2,
  Plus, Minus, FileDown, Palette, Grid3X3, Sparkles, SlidersHorizontal,
  ShoppingCart, Image as ImageIcon, CheckSquare, Square, RotateCcw, Tag,
  Trash2, Layers, Star, ChevronDown, ChevronUp, Edit2, AlertTriangle
} from 'lucide-react';
import logoLya from '../../../assets/logo.jpeg';
import { CustomSelectDropdown } from '../../../components/CustomSelectDropdown';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import {
  getDefaultSelectionForProduct,
  calculateCustomizedDetails,
  parseCustomSkus,
  getAllProductSkuEntries,
  suggestNextCustomSku,
} from '../../../utils/skuBarcodeHelper';

// ==========================================
// 🧩 CONFIGURACIÓN DE HOJA TAMAÑO CARTA (mm)
// ==========================================
const LETTER_W = 215.9;
const LETTER_H = 279.4;

const LABEL_PRESETS = {
  compact: {
    id: 'compact',
    label: 'Chica (24 / hoja)',
    shortLabel: '24 / hoja',
    cols: 3,
    rows: 8,
    marginX: 8,
    marginY: 9,
    gapX: 4,
    gapY: 3.5,
  },
  medium: {
    id: 'medium',
    label: 'Mediana (18 / hoja)',
    shortLabel: '18 / hoja',
    cols: 3,
    rows: 6,
    marginX: 8,
    marginY: 10,
    gapX: 4.5,
    gapY: 4.5,
  },
  large: {
    id: 'large',
    label: 'Grande (10 / hoja)',
    shortLabel: '10 / hoja',
    cols: 2,
    rows: 5,
    marginX: 10,
    marginY: 11,
    gapX: 6,
    gapY: 5.5,
  },
};

// ==========================================
// 🏷️ VISTA PREVIA REAL DE CÓDIGO DE BARRAS
// ==========================================
const BarcodePreview = ({ value, height = 34 }) => {
  const canvasRef = useRef(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    try {
      setHasError(false);
      JsBarcode(canvasRef.current, String(value).trim(), {
        format: 'CODE128',
        width: 1.7,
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
        SKU con caracteres no válidos para Code 128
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
// 🏷️ TARJETA VISUAL DE ETIQUETA (REUTILIZABLE)
// ==========================================
const LabelVisualCard = ({
  productName,
  skuCode,
  priceText,
  summaryText,
  isLya,
  showPrice,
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
          <p className={`text-[9px] font-black tracking-wide leading-none ${
            isLya ? 'text-[#78350F]' : 'text-gray-500'
          }`}>
            Lya Pastelería & Cafetería
          </p>
          <p className="text-xs font-black leading-tight line-clamp-2 mt-0.5">
            {productName}
          </p>
        </div>
      </div>
      {showPrice && (
        <span className={`px-2 py-0.5 rounded-md text-[11px] font-black shrink-0 whitespace-nowrap ${
          isLya
            ? 'bg-[#78350F] text-white'
            : 'border border-gray-700 text-gray-900'
        }`}>
          {priceText}
        </span>
      )}
    </div>

    {summaryText && (
      <p className={`text-[10px] font-extrabold leading-snug mb-1.5 px-2 py-1 rounded-md break-words ${
        isLya
          ? 'bg-[#F1E6D6] text-[#6D3B1A]'
          : 'bg-gray-100 text-gray-700'
      }`}>
        {summaryText}
      </p>
    )}

    <div className="bg-white rounded-lg py-1 px-1.5 border border-black/5">
      <BarcodePreview value={skuCode} height={barcodeHeight} />
    </div>
    <p className={`text-center font-mono text-[10px] font-black tracking-wider mt-1 break-all ${
      isLya ? 'text-[#5D4037]' : 'text-gray-800'
    }`}>
      {skuCode}
    </p>
  </div>
);

// ==========================================
// 🎨 HELPERS PARA PDF DE ALTA RESOLUCIÓN
// ==========================================
const buildCircularLogoDataUrl = (src, borderHex) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 240;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      const scale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
      ctx.lineWidth = 8;
      ctx.strokeStyle = borderHex;
      ctx.stroke();

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

const buildBarcodeDataUrl = (codeValue) => {
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, String(codeValue).trim(), {
      format: 'CODE128',
      width: 3,
      height: 88,
      displayValue: false,
      margin: 10,
      background: '#FFFFFF',
      lineColor: '#000000',
    });
    return {
      dataUrl: canvas.toDataURL('image/png'),
      ratio: canvas.width / canvas.height,
    };
  } catch {
    return null;
  }
};

// ==========================================
// 🚀 MODAL PRINCIPAL: CONTROL DE SKUs + ETIQUETAS Lya
// ==========================================
export const SkuLabelsManagerModal = ({
  isOpen,
  onClose,
  products = [],
  categories = [],
  onUpdateSku,
  onUpdateCustomSkus,
  onBulkGenerateSkus,
  onRefresh,
  showToast,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('skus'); // 'skus' | 'labels'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [skuFilter, setSkuFilter] = useState('ALL'); // 'ALL' | 'MISSING' | 'ASSIGNED'

  // Control de SKUs (base + personalizados guardados en BD)
  const [draftSkus, setDraftSkus] = useState({});
  const [savingRowId, setSavingRowId] = useState(null);
  const [generatingRowId, setGeneratingRowId] = useState(null);
  const [isBulkGenerating, setIsBulkGenerating] = useState(false);
  const [expandedProductIds, setExpandedProductIds] = useState({});
  const [deletingCustomKey, setDeletingCustomKey] = useState(null);
  const inputRefs = useRef({});
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  // Carga fresca al abrir el modal (igual que en Promociones)
  useEffect(() => {
    if (!isOpen) return;
    let isCancelled = false;

    const loadFreshSkus = async () => {
      setIsLoading(true);
      setDraftSkus({});
      try {
        if (onRefreshRef.current) {
          await onRefreshRef.current();
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    loadFreshSkus();
    return () => {
      isCancelled = true;
    };
  }, [isOpen]);

  // Sub-modal en Control de SKUs para CREAR / EDITAR un SKU personalizado
  const [customModalProduct, setCustomModalProduct] = useState(null);
  const [editingCustomId, setEditingCustomId] = useState(null);
  const [customSelection, setCustomSelection] = useState({ tamanoIndex: null, lecheIndex: null, extraIndices: [] });
  const [customSkuCode, setCustomSkuCode] = useState('');
  const [isSavingCustomSku, setIsSavingCustomSku] = useState(false);

  // Pestaña Etiquetas Carta: cantidades por entryId (`productId::BASE` o `productId::customId`)
  const [labelCounts, setLabelCounts] = useState({});
  const [presetKey, setPresetKey] = useState('medium');
  const [labelTheme, setLabelTheme] = useState('lya'); // 'lya' | 'ink_saver'
  const [showPrice, setShowPrice] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Sub-modal en Etiquetas Carta para elegir qué SKUs imprimir de un producto con varios SKUs
  const [pickerProductId, setPickerProductId] = useState(null);

  // ESCÁNER DE CÓDIGO DE BARRAS PARA BUSCAR SKUs EN CONTROL DE SKUs Y ETIQUETAS
  useBarcodeScanner({
    enabled: isOpen && !isLoading && !customModalProduct && !pickerProductId,
    onScan: (scannedCode) => {
      const cleanCode = String(scannedCode || '').trim().replace(/'/g, '-');
      if (cleanCode) {
        setSearchTerm(cleanCode);
      }
    },
  });

  const activeProducts = useMemo(() => {
    return products
      .filter((p) => p.isActive !== false && p.disponible !== false)
      .sort((a, b) => (a.name || a.nombre || '').localeCompare(b.name || b.nombre || ''));
  }, [products]);

  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => { map[c.id] = c.name; });
    return map;
  }, [categories]);

  const entriesByProductId = useMemo(() => {
    const map = {};
    activeProducts.forEach((p) => {
      map[p.id] = getAllProductSkuEntries(p);
    });
    return map;
  }, [activeProducts]);

  const allEntriesMap = useMemo(() => {
    const map = {};
    Object.values(entriesByProductId).forEach((list) => {
      list.forEach((entry) => {
        map[entry.entryId] = entry;
      });
    });
    return map;
  }, [entriesByProductId]);

  useEffect(() => {
    if (isLoading) return;
    setDraftSkus((prev) => {
      const next = { ...prev };
      activeProducts.forEach((p) => {
        if (next[p.id] === undefined) {
          next[p.id] = p.sku || '';
        }
      });
      return next;
    });
  }, [activeProducts, isLoading]);

  const stats = useMemo(() => {
    const withBaseSku = activeProducts.filter((p) => Boolean(p.sku && p.sku.trim())).length;
    const totalCustomSkus = activeProducts.reduce((acc, p) => acc + parseCustomSkus(p).length, 0);
    const withAnySku = activeProducts.filter((p) => (entriesByProductId[p.id]?.length || 0) > 0).length;
    return {
      total: activeProducts.length,
      withSku: withBaseSku,
      missingSku: activeProducts.length - withBaseSku,
      totalCustomSkus,
      withAnySku,
    };
  }, [activeProducts, entriesByProductId]);

  const filteredSkuProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase().replace(/'/g, '-');
    return activeProducts.filter((p) => {
      const name = (p.name || p.nombre || '').toLowerCase();
      const baseSku = (p.sku || '').toLowerCase();
      const customSkus = parseCustomSkus(p);
      const matchCustom = customSkus.some((c) => c.sku.toLowerCase().includes(q));
      const hasBaseSku = Boolean(p.sku && p.sku.trim());

      if (skuFilter === 'MISSING' && hasBaseSku) return false;
      if (skuFilter === 'ASSIGNED' && !hasBaseSku) return false;
      if (selectedCategory !== 'ALL' && p.categoryId !== selectedCategory) return false;
      if (q && !name.includes(q) && !baseSku.includes(q) && !matchCustom) return false;
      return true;
    });
  }, [activeProducts, searchTerm, selectedCategory, skuFilter]);

  const labelEligibleProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase().replace(/'/g, '-');
    return activeProducts.filter((p) => {
      const entries = entriesByProductId[p.id] || [];
      if (entries.length === 0) return false;
      if (selectedCategory !== 'ALL' && p.categoryId !== selectedCategory) return false;
      if (!q) return true;
      const name = (p.name || p.nombre || '').toLowerCase();
      const matchAnySku = entries.some(
        (e) => e.sku.toLowerCase().includes(q) || (e.summaryText || '').toLowerCase().includes(q)
      );
      return name.includes(q) || matchAnySku;
    });
  }, [activeProducts, entriesByProductId, searchTerm, selectedCategory]);

  const resolvedQueue = useMemo(() => {
    const list = [];
    Object.entries(labelCounts).forEach(([entryId, rawQty]) => {
      const qty = Number(rawQty) || 0;
      if (qty <= 0) return;
      const entry = allEntriesMap[entryId];
      if (!entry) return;
      list.push({ ...entry, qty });
    });
    return list;
  }, [labelCounts, allEntriesMap]);

  const totalLabelsSelected = useMemo(
    () => resolvedQueue.reduce((acc, item) => acc + item.qty, 0),
    [resolvedQueue]
  );

  const currentPreset = LABEL_PRESETS[presetKey];
  const labelsPerPage = currentPreset.cols * currentPreset.rows;
  const totalPages = totalLabelsSelected > 0 ? Math.ceil(totalLabelsSelected / labelsPerPage) : 0;

  // ==========================================
  // ⚡ ACCIONES: CONTROL DE SKUs BASE
  // ==========================================
  const handleSaveRowSku = async (product, moveNextIndex = null) => {
    if (savingRowId) return;
    const rawValue = (draftSkus[product.id] ?? product.sku ?? '').trim().toUpperCase();
    const currentValue = (product.sku || '').trim().toUpperCase();

    if (rawValue === currentValue) {
      if (moveNextIndex !== null) {
        const nextProd = filteredSkuProducts[moveNextIndex + 1];
        if (nextProd && inputRefs.current[nextProd.id]) {
          inputRefs.current[nextProd.id].focus();
          inputRefs.current[nextProd.id].select();
        }
      }
      return;
    }

    setSavingRowId(product.id);
    try {
      await onUpdateSku(product.id, rawValue || null);
      setDraftSkus((prev) => ({ ...prev, [product.id]: rawValue }));
      if (moveNextIndex !== null) {
        const nextProd = filteredSkuProducts[moveNextIndex + 1];
        if (nextProd && inputRefs.current[nextProd.id]) {
          setTimeout(() => {
            inputRefs.current[nextProd.id]?.focus();
            inputRefs.current[nextProd.id]?.select();
          }, 50);
        }
      }
    } catch {
      // El toast de error ya lo muestra el controller
    } finally {
      setSavingRowId(null);
    }
  };

  const handleGenerateSingleSku = async (product) => {
    if (generatingRowId || isBulkGenerating) return;
    setGeneratingRowId(product.id);
    try {
      const res = await onBulkGenerateSkus({ productIds: [product.id], prefix: 'LYA' });
      const generated = res?.updated?.[0]?.sku;
      if (generated) {
        setDraftSkus((prev) => ({ ...prev, [product.id]: generated }));
      }
    } finally {
      setGeneratingRowId(null);
    }
  };

  const handleBulkGenerateMissing = async () => {
    if (isBulkGenerating || stats.missingSku === 0) return;
    setIsBulkGenerating(true);
    try {
      const res = await onBulkGenerateSkus({ prefix: 'LYA' });
      if (Array.isArray(res?.updated)) {
        setDraftSkus((prev) => {
          const next = { ...prev };
          res.updated.forEach((item) => { next[item.id] = item.sku; });
          return next;
        });
      }
    } finally {
      setIsBulkGenerating(false);
    }
  };

  // ==========================================
  // 🧩 ACCIONES: SKUs PERSONALIZADOS (GUARDADOS EN BD)
  // ==========================================
  const toggleExpandProduct = (productId) => {
    setExpandedProductIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const openCreateCustomSkuModal = (product) => {
    const existing = parseCustomSkus(product);
    const defaultSel = getDefaultSelectionForProduct(product);
    setCustomModalProduct(product);
    setEditingCustomId(null);
    setCustomSelection(defaultSel);
    setCustomSkuCode(suggestNextCustomSku(product, existing));
  };

  const openEditCustomSkuModal = (product, customEntry) => {
    setCustomModalProduct(product);
    setEditingCustomId(customEntry.id);
    setCustomSelection({
      tamanoIndex: customEntry.selection.tamanoIndex,
      lecheIndex: customEntry.selection.lecheIndex,
      extraIndices: customEntry.selection.extraIndices || [],
    });
    setCustomSkuCode(customEntry.sku);
  };

  const toggleCustomExtra = (idx) => {
    setCustomSelection((prev) => {
      const exists = prev.extraIndices.includes(idx);
      const nextExtras = exists
        ? prev.extraIndices.filter((i) => i !== idx)
        : [...prev.extraIndices, idx].sort((a, b) => a - b);
      return { ...prev, extraIndices: nextExtras };
    });
  };

  const liveCustomModalDetails = useMemo(() => {
    if (!customModalProduct) return null;
    return calculateCustomizedDetails(customModalProduct, customSelection);
  }, [customModalProduct, customSelection]);

  const handleSaveCustomSkuModal = async () => {
    if (!customModalProduct || !liveCustomModalDetails || isSavingCustomSku) return;

    const cleanCode = String(customSkuCode || '').trim().toUpperCase();
    if (!cleanCode) {
      showToast('Ingresa o escanea un código SKU válido', 'warning');
      return;
    }

    if (liveCustomModalDetails.isDefaultConfig) {
      showToast('Esta combinación ya corresponde al SKU base por defecto. Elige al menos una opción distinta.', 'warning');
      return;
    }

    const existingEntries = (entriesByProductId[customModalProduct.id] || []).filter(
      (e) => !e.isDefault && e.id !== editingCustomId
    );
    const duplicateCombo = existingEntries.find(
      (e) => e.signature === liveCustomModalDetails.signature
    );
    if (duplicateCombo) {
      showToast(`Esa misma personalización ya existe con el SKU "${duplicateCombo.sku}".`, 'warning');
      return;
    }

    const existingRaw = parseCustomSkus(customModalProduct);
    const newRecord = {
      id: editingCustomId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `custom-${Date.now()}`),
      sku: cleanCode,
      tamano: liveCustomModalDetails.tamano?.nombre || null,
      leche: liveCustomModalDetails.leche?.nombre || null,
      extras: liveCustomModalDetails.extras.map((ex) => ex.nombre),
    };

    const nextList = editingCustomId
      ? existingRaw.map((item) => (item.id === editingCustomId ? newRecord : item))
      : [...existingRaw, newRecord];

    setIsSavingCustomSku(true);
    try {
      await onUpdateCustomSkus(
        customModalProduct.id,
        nextList,
        editingCustomId
          ? `SKU personalizado actualizado: ${cleanCode}`
          : `SKU personalizado creado: ${cleanCode}`
      );
      setExpandedProductIds((prev) => ({ ...prev, [customModalProduct.id]: true }));
      setCustomModalProduct(null);
      setEditingCustomId(null);
    } catch {
      // El toast de error ya lo mostró el controller
    } finally {
      setIsSavingCustomSku(false);
    }
  };

  const handleDeleteCustomSku = async (product, customEntry) => {
    const key = `${product.id}::${customEntry.id}`;
    if (deletingCustomKey) return;
    setDeletingCustomKey(key);
    try {
      const nextList = parseCustomSkus(product).filter((item) => item.id !== customEntry.id);
      await onUpdateCustomSkus(product.id, nextList, `SKU personalizado "${customEntry.sku}" eliminado`);
      setLabelCounts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } finally {
      setDeletingCustomKey(null);
    }
  };

  // ==========================================
  // 🖨️ ACCIONES: SELECCIÓN DE CANTIDADES EN ETIQUETAS CARTA
  // ==========================================
  const setEntryQty = (entryId, rawQty) => {
    const parsed = Math.max(0, Math.min(500, parseInt(rawQty, 10) || 0));
    setLabelCounts((prev) => {
      if (parsed <= 0) {
        const next = { ...prev };
        delete next[entryId];
        return next;
      }
      return { ...prev, [entryId]: parsed };
    });
  };

  const adjustEntryQty = (entryId, delta) => {
    setLabelCounts((prev) => {
      const nextQty = Math.max(0, Math.min(500, (Number(prev[entryId]) || 0) + delta));
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[entryId];
        return next;
      }
      return { ...prev, [entryId]: nextQty };
    });
  };

  const toggleEntrySelection = (entryId) => {
    setLabelCounts((prev) => {
      const current = Number(prev[entryId]) || 0;
      if (current > 0) {
        const next = { ...prev };
        delete next[entryId];
        return next;
      }
      return { ...prev, [entryId]: 1 };
    });
  };

  const handleSelectAllEntriesOfProduct = (productId) => {
    const entries = entriesByProductId[productId] || [];
    setLabelCounts((prev) => {
      const next = { ...prev };
      entries.forEach((e) => {
        if (!next[e.entryId] || next[e.entryId] <= 0) next[e.entryId] = 1;
      });
      return next;
    });
  };

  const handleClearEntriesOfProduct = (productId) => {
    const entries = entriesByProductId[productId] || [];
    setLabelCounts((prev) => {
      const next = { ...prev };
      entries.forEach((e) => { delete next[e.entryId]; });
      return next;
    });
  };

  const handleSelectAllVisible = () => {
    setLabelCounts((prev) => {
      const next = { ...prev };
      labelEligibleProducts.forEach((p) => {
        const entries = entriesByProductId[p.id] || [];
        entries.forEach((e) => {
          if (!next[e.entryId] || next[e.entryId] <= 0) next[e.entryId] = 1;
        });
      });
      return next;
    });
  };

  const handleClearSelection = () => {
    setLabelCounts({});
  };

  // ==========================================
  // 📄 GENERACIÓN DE PDF MULTIPÁGINA (HOJA CARTA)
  // ==========================================
  const handleDownloadLabelsPdf = async () => {
    if (isGeneratingPdf) return;
    if (totalLabelsSelected === 0) {
      showToast('Selecciona al menos una etiqueta y su cantidad antes de descargar', 'warning');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const isLya = labelTheme === 'lya';
      const preset = LABEL_PRESETS[presetKey];
      const logoBorderHex = isLya ? '#78350F' : '#111827';
      const circularLogo = await buildCircularLogoDataUrl(logoLya, logoBorderHex);

      const expandedLabels = [];
      const barcodeCache = {};
      for (const item of resolvedQueue) {
        const code = item.sku;
        if (!barcodeCache[code]) {
          barcodeCache[code] = buildBarcodeDataUrl(code);
        }
        for (let i = 0; i < item.qty; i++) {
          expandedLabels.push(item);
        }
      }

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter',
      });

      const cellW = (LETTER_W - preset.marginX * 2 - preset.gapX * (preset.cols - 1)) / preset.cols;
      const cellH = (LETTER_H - preset.marginY * 2 - preset.gapY * (preset.rows - 1)) / preset.rows;
      const perPage = preset.cols * preset.rows;

      expandedLabels.forEach((item, globalIndex) => {
        if (globalIndex > 0 && globalIndex % perPage === 0) {
          doc.addPage('letter', 'portrait');
        }

        const indexOnPage = globalIndex % perPage;
        const col = indexOnPage % preset.cols;
        const row = Math.floor(indexOnPage / preset.cols);

        const x = preset.marginX + col * (cellW + preset.gapX);
        const y = preset.marginY + row * (cellH + preset.gapY);

        // 1. Fondo y borde
        if (isLya) {
          doc.setFillColor(250, 246, 240);
          doc.setDrawColor(222, 198, 167);
          doc.setLineWidth(0.35);
          doc.setLineDashPattern(showCutGuides ? [1.3, 1.1] : [], 0);
          doc.roundedRect(x, y, cellW, cellH, 2.2, 2.2, 'FD');
        } else {
          doc.setFillColor(255, 255, 255);
          if (showCutGuides) {
            doc.setDrawColor(180, 185, 195);
            doc.setLineWidth(0.25);
            doc.setLineDashPattern([1.3, 1.1], 0);
            doc.roundedRect(x, y, cellW, cellH, 2, 2, 'FD');
          }
        }
        doc.setLineDashPattern([], 0);

        const padX = presetKey === 'large' ? 3.5 : 2.3;
        const padY = presetKey === 'compact' ? 1.6 : 2.2;
        const innerX = x + padX;
        const innerW = cellW - padX * 2;

        // 2. Cabecera: Logo circular de Lya + Nombre + Precio exacto
        const logoMm = presetKey === 'large' ? 10.2 : presetKey === 'medium' ? 8.0 : 6.4;
        if (circularLogo) {
          doc.addImage(circularLogo, 'PNG', innerX, y + padY, logoMm, logoMm);
        }

        const priceStr = `$${item.finalPrice.toFixed(2)}`;
        const priceFontSize = presetKey === 'large' ? 10.2 : presetKey === 'medium' ? 8.2 : 6.9;

        let priceBoxW = 0;
        if (showPrice) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(priceFontSize);
          priceBoxW = doc.getTextWidth(priceStr) + 3.0;
          const priceBoxH = presetKey === 'large' ? 5.5 : presetKey === 'medium' ? 4.3 : 3.9;
          const px = x + cellW - padX - priceBoxW;
          const py = y + padY + 0.3;

          if (isLya) {
            doc.setFillColor(120, 53, 15);
            doc.roundedRect(px, py, priceBoxW, priceBoxH, 1.3, 1.3, 'F');
            doc.setTextColor(255, 255, 255);
          } else {
            doc.setDrawColor(55, 65, 81);
            doc.setLineWidth(0.25);
            doc.roundedRect(px, py, priceBoxW, priceBoxH, 1.2, 1.2, 'S');
            doc.setTextColor(17, 24, 39);
          }
          doc.text(priceStr, px + priceBoxW / 2, py + priceBoxH * 0.72, { align: 'center' });
        }

        const textStartX = innerX + logoMm + 1.6;
        const textMaxW = Math.max(12, innerW - logoMm - 2.0 - (showPrice ? priceBoxW + 1.4 : 0));

        const brandSize = presetKey === 'large' ? 6.6 : presetKey === 'medium' ? 5.3 : 4.8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(brandSize);
        if (isLya) doc.setTextColor(120, 53, 15);
        else doc.setTextColor(107, 114, 128);
        doc.text('Lya Pastelería & Cafetería', textStartX, y + padY + (presetKey === 'compact' ? 1.9 : 2.5));

        const nameFontSize = presetKey === 'large' ? 9.4 : presetKey === 'medium' ? 7.5 : 6.4;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(nameFontSize);
        if (isLya) doc.setTextColor(62, 39, 35);
        else doc.setTextColor(17, 24, 39);

        const prodName = String(item.product.name || item.product.nombre || 'Producto').trim();
        const maxNameLines = presetKey === 'compact' && item.summaryText ? 1 : 2;
        let nameLines = doc.splitTextToSize(prodName, textMaxW);
        if (nameLines.length > maxNameLines) {
          const last = nameLines[maxNameLines - 1];
          nameLines = [
            ...nameLines.slice(0, maxNameLines - 1),
            `${last.slice(0, Math.max(1, last.length - 2))}...`,
          ];
        }
        const lineStep = presetKey === 'large' ? 3.7 : presetKey === 'medium' ? 2.9 : 2.3;
        const nameY = y + padY + (presetKey === 'compact' ? 4.2 : presetKey === 'medium' ? 5.1 : 5.8);
        nameLines.forEach((line, idx) => {
          doc.text(line, textStartX, nameY + idx * lineStep);
        });

        let cursorY = y + padY + Math.max(logoMm + 1.0, (nameY - (y + padY)) + nameLines.length * lineStep - 0.3);

        // 3. Franja de personalización / opciones
        if (item.summaryText) {
          const pillH = presetKey === 'large' ? 4.6 : presetKey === 'medium' ? 3.7 : 3.0;
          const subFontSize = presetKey === 'large' ? 7.2 : presetKey === 'medium' ? 6.0 : 5.2;

          if (isLya) doc.setFillColor(241, 230, 214);
          else doc.setFillColor(243, 244, 246);
          doc.roundedRect(innerX, cursorY, innerW, pillH, 1.0, 1.0, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(subFontSize);
          if (isLya) doc.setTextColor(109, 59, 26);
          else doc.setTextColor(55, 65, 81);

          const subLines = doc.splitTextToSize(item.summaryText, innerW - 2.4);
          let subText = subLines[0] || item.summaryText;
          if (subLines.length > 1) {
            subText = `${subText.slice(0, Math.max(1, subText.length - 2))}...`;
          }
          doc.text(subText, innerX + 1.2, cursorY + pillH * 0.72);
          cursorY += pillH + 1.0;
        }

        // 4. Código de barras sobre fondo blanco
        const barcodeAsset = barcodeCache[item.sku];
        const skuTextAreaH = presetKey === 'large' ? 4.4 : presetKey === 'medium' ? 3.6 : 3.1;
        const barcodeBoxY = cursorY;
        const barcodeBoxH = Math.max(7.2, (y + cellH - padY - skuTextAreaH) - barcodeBoxY);

        doc.setFillColor(255, 255, 255);
        doc.roundedRect(innerX, barcodeBoxY, innerW, barcodeBoxH, 1.2, 1.2, 'F');

        if (barcodeAsset?.dataUrl) {
          const innerPad = 0.7;
          const availW = innerW - innerPad * 2;
          const availH = barcodeBoxH - innerPad * 2;

          let drawW = availW;
          let drawH = drawW / barcodeAsset.ratio;
          if (drawH > availH) {
            drawH = availH;
            drawW = Math.min(availW, drawH * barcodeAsset.ratio);
          }
          const finalW = Math.min(availW, Math.max(drawW, availW * 0.82));
          const bx = innerX + (innerW - finalW) / 2;
          const by = barcodeBoxY + (barcodeBoxH - drawH) / 2;

          doc.addImage(barcodeAsset.dataUrl, 'PNG', bx, by, finalW, drawH);
        }

        // 5. SKU legible debajo
        const skuFontSize = presetKey === 'large' ? 8.6 : presetKey === 'medium' ? 7.0 : 6.0;
        doc.setFont('courier', 'bold');
        doc.setFontSize(skuFontSize);
        if (isLya) doc.setTextColor(93, 64, 55);
        else doc.setTextColor(31, 41, 55);
        doc.text(item.sku, x + cellW / 2, y + cellH - padY - 0.5, { align: 'center' });
      });

      const themeSlug = isLya ? 'ColorLya' : 'AhorroTinta';
      doc.save(`Etiquetas-SKU-Lya-Carta-${totalLabelsSelected}etiquetas-${themeSlug}.pdf`);
      showToast(`PDF descargado (${totalLabelsSelected} etiquetas en ${totalPages} hoja${totalPages > 1 ? 's' : ''} Carta)`, 'success');
    } catch (error) {
      console.error('Error al generar PDF de etiquetas:', error);
      showToast('Error al generar el PDF de etiquetas', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const pickerProduct = useMemo(
    () => activeProducts.find((p) => p.id === pickerProductId) || null,
    [activeProducts, pickerProductId]
  );
  const pickerEntries = pickerProduct ? (entriesByProductId[pickerProduct.id] || []) : [];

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
        {/* HEADER */}
        <div className="p-5 sm:p-6 md:px-8 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/40 flex flex-col lg:flex-row justify-between lg:items-center gap-4 bg-white dark:bg-gray-900 lya:bg-lya-surface shrink-0 relative">
          <div className="flex items-center gap-3.5 min-w-0 pr-12 lg:pr-0">
            <div className="bg-violet-100 dark:bg-violet-900/30 lya:bg-lya-primary/20 text-violet-600 dark:text-violet-400 lya:text-lya-primary p-3 rounded-2xl border border-violet-200/60 dark:border-violet-800/40 lya:border-lya-primary/30 shrink-0">
              <ScanBarcode size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text tracking-tight leading-tight">
                Control de SKUs y Etiquetas Lya
              </h2>
              <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 leading-snug">
                Crea SKUs base y personalizados; luego elige cuáles imprimir en Hoja Carta
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex flex-1 sm:flex-initial bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-2xl border border-gray-200/80 dark:border-gray-700 lya:border-lya-border/40">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => setActiveTab('skus')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all outline-none disabled:opacity-60 ${
                  activeTab === 'skus'
                    ? 'bg-white dark:bg-gray-900 lya:bg-lya-surface text-violet-600 dark:text-violet-400 lya:text-lya-primary shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:text-gray-800 dark:md:hover:text-white'
                }`}
              >
                <ScanBarcode size={16} />
                <span>Control de SKUs</span>
                {!isLoading && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg">
                    {stats.withSku}/{stats.total}
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => setActiveTab('labels')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all outline-none disabled:opacity-60 ${
                  activeTab === 'labels'
                    ? 'bg-white dark:bg-gray-900 lya:bg-lya-surface text-orange-600 dark:text-orange-400 lya:text-lya-primary shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60 md:hover:text-gray-800 dark:md:hover:text-white'
                }`}
              >
                <Printer size={16} />
                <span>Etiquetas Carta</span>
                {!isLoading && totalLabelsSelected > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-orange-500 lya:bg-lya-primary text-white">
                    {totalLabelsSelected}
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

        {/* ESTADO DE CARGA INICIAL (HOMOLOGADO CON PROMOCIONES) */}
        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
            <Loader2 className="animate-spin text-violet-500 lya:text-lya-primary" size={40} />
            <p className="text-sm font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
              Sincronizando SKUs y etiquetas...
            </p>
          </div>
        ) : (
          <>
            {/* BARRA DE BÚSQUEDA Y FILTROS (EN 2 FILAS LIMPIAS SIN APACHURRAR) */}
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
                    placeholder="Buscar o escanear producto o código SKU..."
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
                    ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
                  ]}
                />
              </div>

              {/* Fila 2: Filtros de estado / Acciones rápidas */}
              {activeTab === 'skus' ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap bg-white dark:bg-gray-900 lya:bg-lya-surface p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 gap-1">
                    {[
                      { id: 'ALL', label: `Todos (${stats.total})` },
                      { id: 'MISSING', label: `Sin SKU (${stats.missingSku})` },
                      { id: 'ASSIGNED', label: `Con SKU (${stats.withSku})` },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSkuFilter(opt.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                          skuFilter === opt.id
                            ? 'bg-violet-500 lya:bg-lya-primary text-white shadow-sm'
                            : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {stats.totalCustomSkus > 0 && (
                      <span className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/25 lya:bg-lya-secondary/15 text-xs font-black text-blue-600 dark:text-blue-300 lya:text-lya-secondary">
                        {stats.totalCustomSkus} SKU{stats.totalCustomSkus !== 1 ? 's' : ''} personalizado{stats.totalCustomSkus !== 1 ? 's' : ''}
                      </span>
                    )}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      disabled={isBulkGenerating || stats.missingSku === 0}
                      onClick={handleBulkGenerateMissing}
                      className="px-4 py-2 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary lya:md:hover:bg-lya-primary/90 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-orange-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all outline-none whitespace-nowrap"
                    >
                      {isBulkGenerating ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}
                      <span>Generar {stats.missingSku > 0 ? `${stats.missingSku} faltantes` : 'faltantes'}</span>
                    </motion.button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                    Mostrando {labelEligibleProducts.length} producto{labelEligibleProducts.length !== 1 ? 's' : ''} con SKU listo para imprimir
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllVisible}
                      disabled={labelEligibleProducts.length === 0}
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
              )}
            </div>

            {/* ============================================================
                PESTAÑA 1: CONTROL DE SKUs (TARJETAS CON SALTO DE LÍNEA LIMPIO)
               ============================================================ */}
            {activeTab === 'skus' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
                <div className="mb-4 px-4 py-3 rounded-2xl bg-violet-50/80 dark:bg-violet-950/30 lya:bg-lya-primary/10 border border-violet-200/60 dark:border-violet-800/40 lya:border-lya-primary/20 flex items-start sm:items-center gap-2.5 text-xs font-bold text-violet-700 dark:text-violet-300 lya:text-lya-text leading-relaxed">
                  <Sparkles size={16} className="shrink-0 mt-0.5 sm:mt-0 text-violet-500 lya:text-lya-primary" />
                  <span>
                    El SKU base entra directo al carrito con las opciones por defecto. Si necesitas códigos para otras presentaciones, créalos en <strong className="font-black">SKUs personalizados</strong> debajo de cada producto.
                  </span>
                </div>

                {filteredSkuProducts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <ScanBarcode size={56} className="text-gray-300 dark:text-gray-700 lya:text-lya-text/20 mb-3" />
                    <p className="text-base font-black text-gray-600 dark:text-gray-400 lya:text-lya-text/70">
                      No se encontraron productos con ese filtro.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5 pb-6">
                    {filteredSkuProducts.map((product, idx) => {
                      const prodName = product.name || product.nombre || 'Producto';
                      const catName = categoryMap[product.categoryId] || 'Sin categoría';
                      const defaultDetails = calculateCustomizedDetails(product);
                      const customEntries = (entriesByProductId[product.id] || []).filter((e) => !e.isDefault);
                      const isExpanded = Boolean(expandedProductIds[product.id]);

                      const savedSku = (product.sku || '').trim().toUpperCase();
                      const draftVal = draftSkus[product.id] !== undefined ? draftSkus[product.id] : savedSku;
                      const normalizedDraft = draftVal.trim().toUpperCase();
                      const isDirty = normalizedDraft !== savedSku;
                      const isSaving = savingRowId === product.id;
                      const isGen = generatingRowId === product.id;

                      return (
                        <div
                          key={product.id}
                          className={`rounded-3xl bg-white dark:bg-gray-900 lya:bg-lya-surface border transition-all shadow-sm overflow-hidden ${
                            isDirty
                              ? 'border-orange-300 dark:border-orange-700 lya:border-lya-primary ring-1 ring-orange-200 dark:ring-orange-900/40'
                              : 'border-gray-200/80 dark:border-gray-800 lya:border-lya-border/35'
                          }`}
                        >
                          <div className="p-4 sm:p-5 space-y-3.5">
                            {/* BLOQUE 1: Foto + Nombre + Precio + Etiquetas */}
                            <div className="flex items-start gap-3.5">
                              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200/70 dark:border-gray-700 shrink-0 flex items-center justify-center">
                                {product.imageUrl || product.image ? (
                                  <img src={product.imageUrl || product.image} alt={prodName} className="w-full h-full object-cover" />
                                ) : (
                                  <ImageIcon size={22} className="text-gray-300 dark:text-gray-600" />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-3">
                                  <h4 className="font-black text-base text-gray-800 dark:text-white lya:text-lya-text leading-snug break-words">
                                    {prodName}
                                  </h4>
                                  <span className="text-sm font-black px-2.5 py-1 rounded-xl bg-orange-50 dark:bg-orange-900/20 lya:bg-lya-primary/10 text-orange-600 dark:text-orange-400 lya:text-lya-primary shrink-0">
                                    ${defaultDetails.finalPrice.toFixed(2)}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                                    {catName}
                                  </span>
                                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                    <ShoppingCart size={11} className="shrink-0" />
                                    <span>
                                      {defaultDetails.summaryText
                                        ? `Por defecto: ${defaultDetails.summaryText}`
                                        : 'Directo al carrito'}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* BLOQUE 2: Input amplio de SKU Base + Botón */}
                            <div className="p-3 rounded-2xl bg-gray-50/90 dark:bg-gray-800/40 lya:bg-lya-bg/70 border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex flex-col sm:flex-row sm:items-center gap-2.5">
                              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 dark:text-gray-500 lya:text-lya-text/50 shrink-0 sm:w-20">
                                SKU Base
                              </span>

                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <div className="relative flex-1 min-w-0">
                                  <ScanBarcode size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                  <input
                                    ref={(el) => { inputRefs.current[product.id] = el; }}
                                    type="text"
                                    maxLength={64}
                                    disabled={isSaving || isGen}
                                    value={draftVal}
                                    onChange={(e) => setDraftSkus((prev) => ({ ...prev, [product.id]: e.target.value.toUpperCase() }))}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveRowSku(product, idx);
                                      }
                                    }}
                                    placeholder="Escanea con la pistola o escribe el SKU..."
                                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 focus:border-violet-500 lya:focus:border-lya-primary text-xs sm:text-sm font-mono font-bold uppercase tracking-wider text-gray-800 dark:text-white lya:text-lya-text outline-none transition-colors"
                                  />
                                  {draftVal && !isSaving && (
                                    <button
                                      type="button"
                                      onClick={() => setDraftSkus((prev) => ({ ...prev, [product.id]: '' }))}
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 md:hover:text-red-500 rounded-full"
                                      title="Limpiar campo"
                                    >
                                      <X size={14} />
                                    </button>
                                  )}
                                </div>

                                {!savedSku && !isDirty ? (
                                  <button
                                    type="button"
                                    disabled={isGen || isBulkGenerating}
                                    onClick={() => handleGenerateSingleSku(product)}
                                    className="px-4 py-2.5 rounded-xl bg-violet-100 md:hover:bg-violet-200 dark:bg-violet-900/30 dark:md:hover:bg-violet-900/50 lya:bg-lya-secondary/20 text-violet-700 dark:text-violet-300 lya:text-lya-secondary text-xs font-black flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                                    title="Autogenerar SKU interno (LYA-XXXX)"
                                  >
                                    {isGen ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}
                                    <span>Generar</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!isDirty || isSaving}
                                    onClick={() => handleSaveRowSku(product, null)}
                                    className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shrink-0 ${
                                      isDirty
                                        ? 'bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white shadow-sm active:scale-95'
                                        : 'bg-emerald-50 dark:bg-emerald-900/25 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/40 cursor-default'
                                    }`}
                                    title={isDirty ? 'Guardar SKU' : 'SKU guardado'}
                                  >
                                    {isSaving ? (
                                      <Loader2 size={15} className="animate-spin" />
                                    ) : isDirty ? (
                                      <Save size={15} />
                                    ) : (
                                      <Check size={15} />
                                    )}
                                    <span>{isDirty ? 'Guardar' : 'Listo'}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* BLOQUE 3: Barra dedicada para SKUs Personalizados */}
                            {defaultDetails.hasOptions && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => toggleExpandProduct(product.id)}
                                  className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all active:scale-95 border ${
                                    isExpanded || customEntries.length > 0
                                      ? 'bg-blue-50 dark:bg-blue-900/25 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
                                      : 'bg-gray-50 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 md:hover:border-blue-300'
                                  }`}
                                >
                                  <SlidersHorizontal size={13} />
                                  <span>
                                    {customEntries.length > 0
                                      ? `Ver ${customEntries.length} SKU${customEntries.length !== 1 ? 's' : ''} personalizado${customEntries.length !== 1 ? 's' : ''}`
                                      : 'SKUs personalizados (0)'}
                                  </span>
                                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openCreateCustomSkuModal(product)}
                                  className="px-3.5 py-2 rounded-xl bg-blue-500 md:hover:bg-blue-600 lya:bg-lya-primary text-white text-xs font-black flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                                >
                                  <Plus size={14} strokeWidth={2.5} />
                                  <span>Nuevo SKU personalizado</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {/* LISTA VERTICAL DESPLEGABLE DE SKUs PERSONALIZADOS */}
                          <AnimatePresence initial={false}>
                            {defaultDetails.hasOptions && isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden border-t border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-gray-50/70 dark:bg-gray-950/40 lya:bg-lya-bg/60"
                              >
                                <div className="p-4 sm:px-5 space-y-2.5">
                                  {customEntries.length === 0 ? (
                                    <p className="text-xs font-bold text-gray-400 dark:text-gray-500 py-4 px-4 rounded-2xl bg-white/80 dark:bg-gray-900/50 lya:bg-lya-surface border border-dashed border-gray-200 dark:border-gray-800 text-center">
                                      Todavía no hay SKUs personalizados para {prodName}. Usa el botón <strong className="text-gray-600 dark:text-gray-300">Nuevo SKU personalizado</strong> para crear otras combinaciones.
                                    </p>
                                  ) : (
                                    <div className="space-y-2">
                                      {customEntries.map((entry) => {
                                        const isDeleting = deletingCustomKey === entry.entryId;
                                        return (
                                          <div
                                            key={entry.entryId}
                                            className="p-3.5 rounded-2xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 space-y-2"
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 lya:bg-lya-primary/15 lya:text-lya-primary">
                                                  {entry.sku}
                                                </span>
                                                <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 lya:text-lya-primary">
                                                  ${entry.finalPrice.toFixed(2)}
                                                </span>
                                                {entry.optionsChanged && (
                                                  <span
                                                    className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center gap-1"
                                                    title="Una de las opciones guardadas ya no existe en el producto"
                                                  >
                                                    <AlertTriangle size={11} /> Revisar opciones
                                                  </span>
                                                )}
                                              </div>

                                              <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                  type="button"
                                                  disabled={isDeleting}
                                                  onClick={() => openEditCustomSkuModal(product, entry)}
                                                  className="px-2.5 py-1.5 rounded-xl bg-blue-50 md:hover:bg-blue-100 dark:bg-blue-900/20 dark:md:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-xs font-bold flex items-center gap-1 transition-colors active:scale-95 disabled:opacity-40"
                                                >
                                                  <Edit2 size={13} />
                                                  <span>Editar</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={isDeleting}
                                                  onClick={() => handleDeleteCustomSku(product, entry)}
                                                  className="p-1.5 rounded-xl bg-red-50 md:hover:bg-red-100 dark:bg-red-900/20 dark:md:hover:bg-red-900/40 text-red-500 transition-colors active:scale-95 disabled:opacity-40"
                                                  title="Eliminar SKU personalizado"
                                                >
                                                  {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                                                </button>
                                              </div>
                                            </div>

                                            <p className="text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text/80 leading-relaxed break-words">
                                              {entry.summaryText || 'Sin opciones'}
                                            </p>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ============================================================
                PESTAÑA 2: ETIQUETAS CARTA (SOLO ELEGIR PRODUCTO Y SUS SKUs)
               ============================================================ */}
            {activeTab === 'labels' && (
              <>
                <div className="px-5 sm:px-6 md:px-8 py-3 bg-white dark:bg-gray-900 lya:bg-lya-surface border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Grid3X3 size={14} className="text-gray-400 shrink-0" />
                      <div className="flex flex-wrap bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
                        {Object.values(LABEL_PRESETS).map((preset) => (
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

                  <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text pt-0.5">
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
                        checked={showCutGuides}
                        onChange={(e) => setShowCutGuides(e.target.checked)}
                        className="accent-orange-500 w-4 h-4 rounded"
                      />
                      <span>Mostrar líneas de recorte</span>
                    </label>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
                  {stats.withAnySku === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center py-12">
                      <Tag size={56} className="text-gray-300 dark:text-gray-700 mb-4" />
                      <h3 className="text-lg font-black text-gray-700 dark:text-gray-200 lya:text-lya-text">
                        Todavía no hay productos con SKU asignado
                      </h3>
                      <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-1 max-w-md">
                        Primero asigna o genera los códigos SKU en Control de SKUs para poder elegir e imprimir sus etiquetas.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('skus')}
                        className="mt-5 px-5 py-2.5 rounded-xl bg-orange-500 lya:bg-lya-primary text-white font-black text-xs shadow-md"
                      >
                        Ir a Control de SKUs
                      </button>
                    </div>
                  ) : labelEligibleProducts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <Search size={48} className="text-gray-300 dark:text-gray-700 mb-3" />
                      <p className="text-sm font-bold text-gray-500">No hay productos que coincidan con tu búsqueda.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-6">
                      {labelEligibleProducts.map((product) => {
                        const prodName = product.name || product.nombre || 'Producto';
                        const catName = categoryMap[product.categoryId] || 'Sin categoría';
                        const entries = entriesByProductId[product.id] || [];
                        const hasMultipleSkus = entries.length > 1;
                        const primaryEntry = entries[0];
                        const isLya = labelTheme === 'lya';

                        const selectedEntriesForProd = entries
                          .map((e) => ({ ...e, qty: Number(labelCounts[e.entryId]) || 0 }))
                          .filter((e) => e.qty > 0);
                        const totalForProduct = selectedEntriesForProd.reduce((sum, e) => sum + e.qty, 0);
                        const isSelected = totalForProduct > 0;

                        const singleQty = Number(labelCounts[primaryEntry.entryId]) || 0;

                        return (
                          <div
                            key={product.id}
                            className={`rounded-3xl p-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-2 transition-all flex flex-col gap-3 shadow-sm ${
                              isSelected
                                ? 'border-orange-500 dark:border-orange-500 lya:border-lya-primary shadow-orange-500/10'
                                : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  hasMultipleSkus
                                    ? setPickerProductId(product.id)
                                    : toggleEntrySelection(primaryEntry.entryId)
                                }
                                className="flex items-center gap-2 min-w-0 text-left outline-none"
                              >
                                {isSelected ? (
                                  <CheckSquare size={18} className="text-orange-500 lya:text-lya-primary shrink-0" />
                                ) : (
                                  <Square size={18} className="text-gray-300 dark:text-gray-600 shrink-0" />
                                )}
                                <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-500 truncate">
                                  {catName}
                                </span>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {hasMultipleSkus && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-300">
                                    {entries.length} SKUs
                                  </span>
                                )}
                                {isSelected && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 lya:bg-lya-primary/15 lya:text-lya-primary">
                                    {totalForProduct} copia{totalForProduct !== 1 ? 's' : ''}
                                  </span>
                                )}
                              </div>
                            </div>

                            <LabelVisualCard
                              productName={prodName}
                              skuCode={primaryEntry.sku}
                              priceText={`$${primaryEntry.finalPrice.toFixed(2)}`}
                              summaryText={primaryEntry.summaryText}
                              isLya={isLya}
                              showPrice={showPrice}
                              showCutGuides={showCutGuides}
                              barcodeHeight={32}
                              onClick={() =>
                                hasMultipleSkus
                                  ? setPickerProductId(product.id)
                                  : toggleEntrySelection(primaryEntry.entryId)
                              }
                            />

                            {!hasMultipleSkus ? (
                              <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => adjustEntryQty(primaryEntry.entryId, -1)}
                                    disabled={singleQty <= 0}
                                    className="w-8 h-8 rounded-xl bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-bg text-gray-700 dark:text-gray-200 flex items-center justify-center disabled:opacity-35 transition-colors active:scale-90"
                                  >
                                    <Minus size={14} strokeWidth={2.5} />
                                  </button>
                                  <input
                                    type="number"
                                    min="0"
                                    max="500"
                                    value={singleQty === 0 ? '' : singleQty}
                                    placeholder="0"
                                    onChange={(e) => setEntryQty(primaryEntry.entryId, e.target.value)}
                                    className="w-14 h-8 text-center rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 font-black text-sm text-gray-800 dark:text-white lya:text-lya-text outline-none focus:border-orange-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => adjustEntryQty(primaryEntry.entryId, 1)}
                                    className="w-8 h-8 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white flex items-center justify-center transition-colors active:scale-90"
                                  >
                                    <Plus size={14} strokeWidth={2.5} />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1">
                                  {[5, 10].map((inc) => (
                                    <button
                                      key={inc}
                                      type="button"
                                      onClick={() => adjustEntryQty(primaryEntry.entryId, inc)}
                                      className="px-2 py-1.5 rounded-lg text-[11px] font-black bg-gray-100 md:hover:bg-orange-100 dark:bg-gray-800 dark:md:hover:bg-orange-900/30 lya:bg-lya-bg text-gray-600 dark:text-gray-300 md:hover:text-orange-600 transition-colors active:scale-95"
                                    >
                                      +{inc}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2 pt-1 mt-auto">
                                {selectedEntriesForProd.length > 0 && (
                                  <div className="space-y-1.5 max-h-28 overflow-y-auto custom-scrollbar pr-0.5">
                                    {selectedEntriesForProd.map((sel) => (
                                      <div
                                        key={sel.entryId}
                                        className="px-2.5 py-1.5 rounded-xl bg-orange-50/70 dark:bg-orange-950/25 lya:bg-lya-bg border border-orange-200/70 dark:border-orange-900/40 text-[11px] space-y-0.5"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <strong className="font-mono text-orange-600 dark:text-orange-400">
                                            {sel.sku}
                                          </strong>
                                          <span className="font-black text-orange-600 dark:text-orange-400 shrink-0">
                                            x{sel.qty}
                                          </span>
                                        </div>
                                        <p className="font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text leading-snug break-words">
                                          {sel.summaryText || 'Base'}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setPickerProductId(product.id)}
                                  className="w-full py-2.5 px-3 rounded-xl bg-violet-50 md:hover:bg-violet-100 dark:bg-violet-900/20 dark:md:hover:bg-violet-900/40 lya:bg-lya-primary/15 lya:md:hover:bg-lya-primary/25 text-violet-600 dark:text-violet-300 lya:text-lya-primary font-black text-xs flex items-center justify-center gap-1.5 border border-violet-200/70 dark:border-violet-800/40 lya:border-lya-primary/30 transition-all active:scale-95"
                                >
                                  <ScanBarcode size={14} />
                                  <span>
                                    {isSelected
                                      ? `Editar SKUs elegidos (${entries.length} disponibles)`
                                      : `Elegir SKUs a imprimir (${entries.length})`}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* FOOTER DE DESCARGA PDF */}
                <div className="p-4 sm:px-8 sm:py-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                  <div className="text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text text-center sm:text-left">
                    {totalLabelsSelected > 0 ? (
                      <span className="flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                        <Layers size={15} className="text-orange-500 lya:text-lya-primary shrink-0" />
                        <strong className="font-black text-orange-600 dark:text-orange-400 lya:text-lya-primary">
                          {totalLabelsSelected} etiqueta{totalLabelsSelected !== 1 ? 's' : ''}
                        </strong>
                        <span>({resolvedQueue.length} SKU{resolvedQueue.length !== 1 ? 's' : ''}) ·</span>
                        <strong className="font-black">
                          {totalPages} hoja{totalPages !== 1 ? 's' : ''} Carta
                        </strong>
                        <span>({currentPreset.shortLabel})</span>
                      </span>
                    ) : (
                      <span className="text-gray-400 dark:text-gray-500">
                        Selecciona los productos y elige qué SKUs y cuántas copias imprimir.
                      </span>
                    )}
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={isGeneratingPdf || totalLabelsSelected === 0}
                    onClick={handleDownloadLabelsPdf}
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
          </>
        )}

        {/* ============================================================
            SUB-MODAL 1 (EN CONTROL DE SKUs): CREAR / EDITAR SKU PERSONALIZADO
           ============================================================ */}
        <AnimatePresence>
          {customModalProduct && liveCustomModalDetails && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface w-full max-w-lg rounded-[2rem] shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 overflow-hidden flex flex-col max-h-[90vh]"
              >
                <div className="p-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-black text-gray-800 dark:text-white lya:text-lya-text truncate">
                      {editingCustomId ? 'Editar SKU personalizado' : 'Nuevo SKU personalizado'}
                    </h3>
                    <p className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 truncate">
                      {customModalProduct.name || customModalProduct.nombre} · Precio calculado: ${liveCustomModalDetails.finalPrice.toFixed(2)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSavingCustomSku}
                    onClick={() => setCustomModalProduct(null)}
                    className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 md:hover:text-gray-800 dark:md:hover:text-white transition-colors disabled:opacity-50"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text">
                        Código SKU *
                      </label>
                      <button
                        type="button"
                        disabled={isSavingCustomSku}
                        onClick={() =>
                          setCustomSkuCode(
                            suggestNextCustomSku(customModalProduct, parseCustomSkus(customModalProduct))
                          )
                        }
                        className="text-[11px] font-black text-violet-600 dark:text-violet-400 lya:text-lya-primary flex items-center gap-1 md:hover:underline"
                      >
                        <Wand2 size={11} /> Sugerir código
                      </button>
                    </div>
                    <div className="relative">
                      <ScanBarcode size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        maxLength={64}
                        disabled={isSavingCustomSku}
                        value={customSkuCode}
                        onChange={(e) => setCustomSkuCode(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="Ej: LYA-0001-1 o escanea con pistola"
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 focus:border-violet-500 lya:focus:border-lya-primary font-mono text-sm font-black uppercase tracking-wider text-gray-800 dark:text-white lya:text-lya-text outline-none"
                      />
                    </div>
                  </div>

                  {liveCustomModalDetails.isDefaultConfig && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
                      <AlertTriangle size={15} className="shrink-0" />
                      <span>
                        Esta combinación ya es la de <strong className="font-black">por defecto</strong> (usa el SKU base). Cambia al menos una opción para crear un SKU personalizado.
                      </span>
                    </div>
                  )}

                  {liveCustomModalDetails.parsedOptions.tamanos.length > 0 && (
                    <div>
                      <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text block mb-2">
                        Tamaño
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {liveCustomModalDetails.parsedOptions.tamanos.map((opt, idx) => {
                          const active = customSelection.tamanoIndex === idx;
                          const isDef = liveCustomModalDetails.defaultSelection.tamanoIndex === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isSavingCustomSku}
                              onClick={() => setCustomSelection((prev) => ({ ...prev, tamanoIndex: idx }))}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all active:scale-95 flex items-center gap-1.5 ${
                                active
                                  ? 'bg-orange-500 lya:bg-lya-primary text-white border-transparent shadow-sm'
                                  : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 lya:text-lya-text border-gray-200 dark:border-gray-700 lya:border-lya-border/40'
                              }`}
                            >
                              {isDef && <Star size={11} className={active ? 'text-white' : 'text-amber-500'} />}
                              <span>{opt.nombre}</span>
                              {opt.precioAdicional > 0 && (
                                <span className={active ? 'text-white/90' : 'text-orange-500 lya:text-lya-primary'}>
                                  +${opt.precioAdicional.toFixed(2)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {liveCustomModalDetails.parsedOptions.leches.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text">
                          Tipo de leche
                        </label>
                        {customSelection.lecheIndex !== null && (
                          <button
                            type="button"
                            disabled={isSavingCustomSku}
                            onClick={() => setCustomSelection((prev) => ({ ...prev, lecheIndex: null }))}
                            className="text-[11px] font-bold text-gray-400 md:hover:text-orange-500"
                          >
                            Sin leche
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {liveCustomModalDetails.parsedOptions.leches.map((opt, idx) => {
                          const active = customSelection.lecheIndex === idx;
                          const isDef = liveCustomModalDetails.defaultSelection.lecheIndex === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isSavingCustomSku}
                              onClick={() => setCustomSelection((prev) => ({ ...prev, lecheIndex: active ? null : idx }))}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all active:scale-95 flex items-center gap-1.5 ${
                                active
                                  ? 'bg-orange-500 lya:bg-lya-primary text-white border-transparent shadow-sm'
                                  : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 lya:text-lya-text border-gray-200 dark:border-gray-700 lya:border-lya-border/40'
                              }`}
                            >
                              {isDef && <Star size={11} className={active ? 'text-white' : 'text-amber-500'} />}
                              <span>{opt.nombre}</span>
                              {opt.precioAdicional > 0 && (
                                <span className={active ? 'text-white/90' : 'text-orange-500 lya:text-lya-primary'}>
                                  +${opt.precioAdicional.toFixed(2)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {liveCustomModalDetails.parsedOptions.extras.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 lya:text-lya-text">
                          Extras (selección múltiple)
                        </label>
                        {customSelection.extraIndices.length > 0 && (
                          <button
                            type="button"
                            disabled={isSavingCustomSku}
                            onClick={() => setCustomSelection((prev) => ({ ...prev, extraIndices: [] }))}
                            className="text-[11px] font-bold text-gray-400 md:hover:text-orange-500"
                          >
                            Limpiar
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {liveCustomModalDetails.parsedOptions.extras.map((opt, idx) => {
                          const active = customSelection.extraIndices.includes(idx);
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isSavingCustomSku}
                              onClick={() => toggleCustomExtra(idx)}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all active:scale-95 ${
                                active
                                  ? 'bg-violet-500 lya:bg-lya-secondary text-white border-transparent shadow-sm'
                                  : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 lya:text-lya-text border-gray-200 dark:border-gray-700 lya:border-lya-border/40'
                              }`}
                            >
                              {opt.nombre}
                              {opt.precioAdicional > 0 && (
                                <span className={`ml-1.5 ${active ? 'text-white/90' : 'text-violet-500 lya:text-lya-secondary'}`}>
                                  +${opt.precioAdicional.toFixed(2)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 block mb-2">
                      Vista previa de su etiqueta
                    </span>
                    <LabelVisualCard
                      productName={customModalProduct.name || customModalProduct.nombre}
                      skuCode={String(customSkuCode || 'SIN-SKU').trim().toUpperCase()}
                      priceText={`$${liveCustomModalDetails.finalPrice.toFixed(2)}`}
                      summaryText={liveCustomModalDetails.summaryText}
                      isLya={labelTheme === 'lya'}
                      showPrice={showPrice}
                      showCutGuides={showCutGuides}
                      barcodeHeight={36}
                    />
                  </div>
                </div>

                <div className="p-4 border-t border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-gray-50 dark:bg-gray-900/50 lya:bg-lya-bg flex gap-3">
                  <button
                    type="button"
                    disabled={isSavingCustomSku}
                    onClick={() => setCustomModalProduct(null)}
                    className="flex-1 py-3 rounded-xl bg-gray-200/70 dark:bg-gray-800 lya:bg-lya-surface text-gray-600 dark:text-gray-300 font-black text-xs sm:text-sm disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isSavingCustomSku || liveCustomModalDetails.isDefaultConfig || !String(customSkuCode || '').trim()}
                    onClick={handleSaveCustomSkuModal}
                    className="flex-[1.6] py-3 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm shadow-md shadow-orange-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSavingCustomSku ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    <span>{isSavingCustomSku ? 'Guardando...' : (editingCustomId ? 'Actualizar SKU' : 'Guardar SKU personalizado')}</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ============================================================
            SUB-MODAL 2 (EN ETIQUETAS CARTA): ELEGIR SKUs DE UN PRODUCTO
           ============================================================ */}
        <AnimatePresence>
          {pickerProduct && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface w-full max-w-4xl rounded-[2rem] shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 overflow-hidden flex flex-col max-h-[88vh]"
              >
                <div className="p-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0 flex items-center justify-center border border-gray-200 dark:border-gray-700">
                      {pickerProduct.imageUrl || pickerProduct.image ? (
                        <img src={pickerProduct.imageUrl || pickerProduct.image} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon size={20} className="text-gray-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg font-black text-gray-800 dark:text-white lya:text-lya-text truncate">
                        SKUs de {pickerProduct.name || pickerProduct.nombre}
                      </h3>
                      <p className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60">
                        Elige qué SKUs quieres imprimir y cuántas etiquetas de cada uno
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSelectAllEntriesOfProduct(pickerProduct.id)}
                      className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-xs font-black text-gray-700 dark:text-gray-200 md:hover:bg-orange-100 md:hover:text-orange-600 transition-colors"
                    >
                      Marcar todos
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClearEntriesOfProduct(pickerProduct.id)}
                      className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-xs font-black text-gray-500 md:hover:text-red-500 transition-colors"
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerProductId(null)}
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-500 md:hover:text-gray-800 dark:md:hover:text-white transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 custom-scrollbar bg-gray-50/50 dark:bg-gray-950/30 lya:bg-lya-bg/50">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {pickerEntries.map((entry) => {
                      const qty = Number(labelCounts[entry.entryId]) || 0;
                      const isSel = qty > 0;

                      return (
                        <div
                          key={entry.entryId}
                          className={`rounded-3xl p-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-2 transition-all flex flex-col gap-3 shadow-sm ${
                            isSel
                              ? 'border-orange-500 lya:border-lya-primary'
                              : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleEntrySelection(entry.entryId)}
                              className="flex items-center gap-2 text-left outline-none"
                            >
                              {isSel ? (
                                <CheckSquare size={18} className="text-orange-500 lya:text-lya-primary shrink-0" />
                              ) : (
                                <Square size={18} className="text-gray-300 dark:text-gray-600 shrink-0" />
                              )}
                              <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1 ${
                                entry.isDefault
                                  ? 'bg-emerald-50 dark:bg-emerald-900/25 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-blue-50 dark:bg-blue-900/25 text-blue-600 dark:text-blue-400'
                              }`}>
                                {entry.isDefault ? <><Star size={9} /> Por defecto</> : <><SlidersHorizontal size={9} /> Personalizado</>}
                              </span>
                            </button>

                            {isSel && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400">
                                {qty} copia{qty !== 1 ? 's' : ''}
                              </span>
                            )}
                          </div>

                          <LabelVisualCard
                            productName={pickerProduct.name || pickerProduct.nombre}
                            skuCode={entry.sku}
                            priceText={`$${entry.finalPrice.toFixed(2)}`}
                            summaryText={entry.summaryText}
                            isLya={labelTheme === 'lya'}
                            showPrice={showPrice}
                            showCutGuides={showCutGuides}
                            barcodeHeight={32}
                            onClick={() => toggleEntrySelection(entry.entryId)}
                          />

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => adjustEntryQty(entry.entryId, -1)}
                                disabled={qty <= 0}
                                className="w-8 h-8 rounded-xl bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-bg text-gray-700 dark:text-gray-200 flex items-center justify-center disabled:opacity-35 transition-colors active:scale-90"
                              >
                                <Minus size={14} strokeWidth={2.5} />
                              </button>
                              <input
                                type="number"
                                min="0"
                                max="500"
                                value={qty === 0 ? '' : qty}
                                placeholder="0"
                                onChange={(e) => setEntryQty(entry.entryId, e.target.value)}
                                className="w-14 h-8 text-center rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 font-black text-sm text-gray-800 dark:text-white lya:text-lya-text outline-none focus:border-orange-500"
                              />
                              <button
                                type="button"
                                onClick={() => adjustEntryQty(entry.entryId, 1)}
                                className="w-8 h-8 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white flex items-center justify-center transition-colors active:scale-90"
                              >
                                <Plus size={14} strokeWidth={2.5} />
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              {[5, 10].map((inc) => (
                                <button
                                  key={inc}
                                  type="button"
                                  onClick={() => adjustEntryQty(entry.entryId, inc)}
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
                </div>

                <div className="p-4 border-t border-gray-100 dark:border-gray-800 lya:border-lya-border/30 bg-white dark:bg-gray-900 lya:bg-lya-surface flex justify-end">
                  <button
                    type="button"
                    onClick={() => setPickerProductId(null)}
                    className="px-6 py-2.5 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm shadow-md active:scale-95 transition-all"
                  >
                    Listo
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