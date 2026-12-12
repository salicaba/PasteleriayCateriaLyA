// frontend/src/utils/skuBarcodeHelper.js

const isPlaceholderOption = (name) =>
  String(name || '').trim().toLowerCase().includes('elegir');

const normName = (str) => String(str || '').trim().toLowerCase();

export const parseProductOptions = (product) => {
  let ops = product?.opciones;
  if (typeof ops === 'string') {
    try { ops = JSON.parse(ops); } catch { ops = {}; }
  }
  if (typeof ops === 'string') {
    try { ops = JSON.parse(ops); } catch { ops = {}; }
  }
  if (!ops || typeof ops !== 'object') {
    ops = {};
  }

  const normalizeList = (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => {
        if (typeof item === 'string') {
          return { nombre: item.trim(), precioAdicional: 0 };
        }
        return {
          nombre: String(item?.nombre || '').trim(),
          precioAdicional: Number(item?.precioAdicional || 0) || 0,
        };
      })
      .filter((item) => item.nombre.length > 0);
  };

  return {
    tamanos: normalizeList(ops.tamanos),
    leches: normalizeList(ops.leches),
    extras: normalizeList(ops.extras),
    defaults: {
      tamano: ops?.defaults?.tamano || '',
      leche: ops?.defaults?.leche || '',
    },
  };
};

export const parseCustomSkus = (product) => {
  let raw = product?.customSkus;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = []; }
  }
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = []; }
  }
  if (!Array.isArray(raw)) return [];

  return raw
    .filter((entry) => entry && entry.sku && String(entry.sku).trim().length > 0)
    .map((entry, idx) => ({
      id: entry.id ? String(entry.id) : `custom-${idx}-${entry.sku}`,
      sku: String(entry.sku).trim().toUpperCase(),
      tamano: entry.tamano ? String(entry.tamano).trim() : null,
      leche: entry.leche ? String(entry.leche).trim() : null,
      extras: Array.isArray(entry.extras)
        ? [...new Set(entry.extras.map((e) => String(e || '').trim()).filter(Boolean))]
        : [],
    }));
};

export const hasProductOptions = (product) => {
  const { tamanos, leches, extras } = parseProductOptions(product);
  return tamanos.length + leches.length + extras.length > 0;
};

/**
 * Replica exactamente la lógica del botón "+" rápido de ProductCard:
 * toma el default configurado en el producto y, si no tiene, la primera opción válida.
 */
export const getDefaultSelectionForProduct = (product) => {
  const { tamanos, leches, defaults } = parseProductOptions(product);

  let tamanoIndex = null;
  if (tamanos.length > 0) {
    if (defaults.tamano && !isPlaceholderOption(defaults.tamano)) {
      const idx = tamanos.findIndex((t) => t.nombre === defaults.tamano);
      if (idx >= 0) tamanoIndex = idx;
    }
    if (tamanoIndex === null) {
      const firstValid = tamanos.findIndex((t) => !isPlaceholderOption(t.nombre));
      if (firstValid >= 0) tamanoIndex = firstValid;
    }
  }

  let lecheIndex = null;
  if (leches.length > 0) {
    if (defaults.leche && !isPlaceholderOption(defaults.leche)) {
      const idx = leches.findIndex((l) => l.nombre === defaults.leche);
      if (idx >= 0) lecheIndex = idx;
    }
    if (lecheIndex === null) {
      const firstValid = leches.findIndex((l) => !isPlaceholderOption(l.nombre));
      if (firstValid >= 0) lecheIndex = firstValid;
    }
  }

  return {
    tamanoIndex,
    lecheIndex,
    extraIndices: [],
  };
};

export const buildSelectionKey = (selection = null) => {
  if (!selection) return 'NONE';
  const parts = [];
  if (selection.tamanoIndex !== null && selection.tamanoIndex !== undefined && selection.tamanoIndex >= 0) {
    parts.push(`T${selection.tamanoIndex}`);
  }
  if (selection.lecheIndex !== null && selection.lecheIndex !== undefined && selection.lecheIndex >= 0) {
    parts.push(`L${selection.lecheIndex}`);
  }
  if (Array.isArray(selection.extraIndices) && selection.extraIndices.length > 0) {
    const sorted = [
      ...new Set(
        selection.extraIndices
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 0)
      ),
    ].sort((a, b) => a - b);
    if (sorted.length > 0) {
      parts.push(`E${sorted.join('X')}`);
    }
  }
  return parts.length > 0 ? parts.join('') : 'NONE';
};

export const buildNamedSignature = ({ tamano = null, leche = null, extras = [] } = {}) => {
  const t = normName(tamano);
  const l = normName(leche);
  const ex = Array.isArray(extras)
    ? [...new Set(extras.map(normName).filter(Boolean))].sort().join('|')
    : '';
  return `T:${t}||L:${l}||E:${ex}`;
};

export const encodeSmartSku = (baseSku, selection = null, defaultSelection = null) => {
  const cleanBase = String(baseSku || '').trim().toUpperCase();
  if (!cleanBase) return '';

  const selKey = buildSelectionKey(selection);
  const defKey = buildSelectionKey(defaultSelection);

  if (selKey === defKey) {
    return cleanBase;
  }
  return `${cleanBase}.${selKey}`;
};

export const calculateCustomizedDetails = (product, selection = undefined) => {
  const parsed = parseProductOptions(product);
  const basePrice = Number(product?.basePrice ?? product?.precioBase ?? product?.precio ?? 0) || 0;
  const hasOptions = parsed.tamanos.length + parsed.leches.length + parsed.extras.length > 0;

  const defaultSelection = getDefaultSelectionForProduct(product);
  const effectiveSelection = selection === undefined ? defaultSelection : selection;

  const tamanoObj =
    effectiveSelection?.tamanoIndex !== null &&
    effectiveSelection?.tamanoIndex !== undefined &&
    parsed.tamanos[effectiveSelection.tamanoIndex]
      ? parsed.tamanos[effectiveSelection.tamanoIndex]
      : null;

  const lecheObj =
    effectiveSelection?.lecheIndex !== null &&
    effectiveSelection?.lecheIndex !== undefined &&
    parsed.leches[effectiveSelection.lecheIndex]
      ? parsed.leches[effectiveSelection.lecheIndex]
      : null;

  const validExtraIndices = Array.isArray(effectiveSelection?.extraIndices)
    ? [...new Set(effectiveSelection.extraIndices.map(Number))]
        .filter((idx) => Boolean(parsed.extras[idx]))
        .sort((a, b) => a - b)
    : [];

  const extrasObjs = validExtraIndices.map((idx) => parsed.extras[idx]);

  const extrasTotal =
    (tamanoObj ? tamanoObj.precioAdicional : 0) +
    (lecheObj ? lecheObj.precioAdicional : 0) +
    extrasObjs.reduce((acc, ex) => acc + ex.precioAdicional, 0);

  const summaryParts = [];
  if (tamanoObj) summaryParts.push(tamanoObj.nombre);
  if (lecheObj) summaryParts.push(lecheObj.nombre);
  extrasObjs.forEach((ex) => summaryParts.push(`+${ex.nombre}`));

  const normalizedSelection = {
    tamanoIndex: tamanoObj ? effectiveSelection.tamanoIndex : null,
    lecheIndex: lecheObj ? effectiveSelection.lecheIndex : null,
    extraIndices: validExtraIndices,
  };

  const selectionKey = buildSelectionKey(normalizedSelection);
  const defaultSelectionKey = buildSelectionKey(defaultSelection);
  const isDefaultConfig = selectionKey === defaultSelectionKey;
  const isCustomized = !isDefaultConfig;
  const encodedSku = encodeSmartSku(product?.sku, normalizedSelection, defaultSelection);

  return {
    parsedOptions: parsed,
    hasOptions,
    defaultSelection,
    defaultSelectionKey,
    isDefaultConfig,
    isCustomized,
    selection: normalizedSelection,
    selectionKey,
    signature: buildNamedSignature({
      tamano: tamanoObj?.nombre || null,
      leche: lecheObj?.nombre || null,
      extras: extrasObjs.map((e) => e.nombre),
    }),
    tamano: tamanoObj,
    leche: lecheObj,
    extras: extrasObjs,
    basePrice,
    extrasTotal,
    finalPrice: basePrice + extrasTotal,
    summaryText: summaryParts.join(' · '),
    encodedSku,
  };
};

/**
 * Resuelve un SKU personalizado guardado en BD (por nombres de opciones) contra
 * las opciones y precios actuales del producto.
 */
export const calculateDetailsFromNamedOptions = (product, { tamano = null, leche = null, extras = [] } = {}) => {
  const parsed = parseProductOptions(product);
  const basePrice = Number(product?.basePrice ?? product?.precioBase ?? product?.precio ?? 0) || 0;
  const hasOptions = parsed.tamanos.length + parsed.leches.length + parsed.extras.length > 0;

  let optionsChanged = false;

  let tamanoObj = null;
  let tamanoIndex = null;
  if (tamano) {
    const idx = parsed.tamanos.findIndex((t) => normName(t.nombre) === normName(tamano));
    if (idx >= 0) {
      tamanoIndex = idx;
      tamanoObj = parsed.tamanos[idx];
    } else {
      optionsChanged = true;
    }
  }

  let lecheObj = null;
  let lecheIndex = null;
  if (leche) {
    const idx = parsed.leches.findIndex((l) => normName(l.nombre) === normName(leche));
    if (idx >= 0) {
      lecheIndex = idx;
      lecheObj = parsed.leches[idx];
    } else {
      optionsChanged = true;
    }
  }

  const extrasObjs = [];
  const extraIndices = [];
  const cleanExtras = Array.isArray(extras) ? extras : [];
  cleanExtras.forEach((extraName) => {
    const idx = parsed.extras.findIndex((ex) => normName(ex.nombre) === normName(extraName));
    if (idx >= 0) {
      if (!extraIndices.includes(idx)) {
        extraIndices.push(idx);
        extrasObjs.push(parsed.extras[idx]);
      }
    } else if (String(extraName || '').trim()) {
      optionsChanged = true;
    }
  });
  extraIndices.sort((a, b) => a - b);

  const extrasTotal =
    (tamanoObj ? tamanoObj.precioAdicional : 0) +
    (lecheObj ? lecheObj.precioAdicional : 0) +
    extrasObjs.reduce((acc, ex) => acc + ex.precioAdicional, 0);

  const summaryParts = [];
  if (tamanoObj) summaryParts.push(tamanoObj.nombre);
  else if (tamano) summaryParts.push(tamano);

  if (lecheObj) summaryParts.push(lecheObj.nombre);
  else if (leche) summaryParts.push(leche);

  if (extrasObjs.length > 0) {
    extrasObjs.forEach((ex) => summaryParts.push(`+${ex.nombre}`));
  } else if (cleanExtras.length > 0) {
    cleanExtras.forEach((ex) => summaryParts.push(`+${ex}`));
  }

  return {
    parsedOptions: parsed,
    hasOptions,
    isDefaultConfig: false,
    isCustomized: true,
    optionsChanged,
    selection: { tamanoIndex, lecheIndex, extraIndices },
    signature: buildNamedSignature({
      tamano: tamanoObj?.nombre || tamano || null,
      leche: lecheObj?.nombre || leche || null,
      extras: extrasObjs.length > 0 ? extrasObjs.map((e) => e.nombre) : cleanExtras,
    }),
    tamano: tamanoObj,
    leche: lecheObj,
    extras: extrasObjs,
    basePrice,
    extrasTotal,
    finalPrice: basePrice + extrasTotal,
    summaryText: summaryParts.join(' · '),
  };
};

/**
 * Devuelve todos los SKUs registrados para un producto (base por defecto + personalizados).
 */
export const getAllProductSkuEntries = (product) => {
  const entries = [];
  const baseSku = product?.sku ? String(product.sku).trim().toUpperCase() : '';

  if (baseSku) {
    const defDetails = calculateCustomizedDetails(product);
    entries.push({
      entryId: `${product.id}::BASE`,
      id: 'BASE',
      sku: baseSku,
      isDefault: true,
      productId: product.id,
      product,
      tamano: defDetails.tamano,
      leche: defDetails.leche,
      extras: defDetails.extras,
      finalPrice: defDetails.finalPrice,
      summaryText: defDetails.summaryText,
      optionsChanged: false,
      selection: defDetails.selection,
      signature: defDetails.signature,
    });
  }

  const customList = parseCustomSkus(product);
  customList.forEach((item) => {
    const resolved = calculateDetailsFromNamedOptions(product, item);
    entries.push({
      entryId: `${product.id}::${item.id}`,
      id: item.id,
      sku: item.sku,
      isDefault: false,
      productId: product.id,
      product,
      rawItem: item,
      tamano: resolved.tamano,
      leche: resolved.leche,
      extras: resolved.extras,
      finalPrice: resolved.finalPrice,
      summaryText: resolved.summaryText,
      optionsChanged: resolved.optionsChanged,
      selection: resolved.selection,
      signature: resolved.signature,
    });
  });

  return entries;
};

/**
 * Sugiere un código correlativo limpio para un nuevo SKU personalizado (ej. LYA-0001-1).
 */
export const suggestNextCustomSku = (product, existingCustomSkus = []) => {
  const base = product?.sku ? String(product.sku).trim().toUpperCase() : 'LYA-VAR';
  const used = new Set(
    existingCustomSkus.map((c) => String(c?.sku || '').trim().toUpperCase()).filter(Boolean)
  );
  if (base) used.add(base);

  let n = 1;
  while (used.has(`${base}-${n}`)) {
    n += 1;
  }
  return `${base}-${n}`;
};

// ==========================================
// 🔫 DECODIFICADOR PARA PISTOLA LECTORA DEL POS
// ==========================================
export const decodeScannedSku = (rawScan, products = []) => {
  const cleaned = String(rawScan || '').trim().toUpperCase();
  if (!cleaned) return null;

  // Respaldo para pistolas en layout US escribiendo sobre teclado ES-MX (' -> -)
  const fixedDash = cleaned.replace(/'/g, '-');
  const activeProducts = products.filter(
    (p) => p.isActive !== false && p.disponible !== false
  );

  // 1. Prioridad máxima: coincidencia exacta con un SKU personalizado guardado en BD
  for (const product of activeProducts) {
    const customList = parseCustomSkus(product);
    const matchedCustom = customList.find((entry) => {
      const entrySku = String(entry.sku || '').trim().toUpperCase();
      return entrySku === cleaned || entrySku === fixedDash;
    });

    if (matchedCustom) {
      const resolved = calculateDetailsFromNamedOptions(product, matchedCustom);
      return {
        product,
        matchedCustomSku: matchedCustom,
        encodedSku: matchedCustom.sku,
        fallbackToModal: resolved.optionsChanged,
        ...resolved,
      };
    }
  }

  // 2. Coincidencia exacta con SKU base -> aplica la configuración por defecto y entra DIRECTO al carrito
  const findProductByBaseSku = (candidate) => {
    const exact = activeProducts.find(
      (p) => p.sku && String(p.sku).trim().toUpperCase() === candidate
    );
    if (exact) return exact;
    const candidateDash = candidate.replace(/'/g, '-');
    return (
      activeProducts.find(
        (p) => p.sku && String(p.sku).trim().toUpperCase() === candidateDash
      ) || null
    );
  };

  const directMatch = findProductByBaseSku(cleaned);
  if (directMatch) {
    const defaultSel = getDefaultSelectionForProduct(directMatch);
    const details = calculateCustomizedDetails(directMatch, defaultSel);
    const requiresModalFallback =
      details.parsedOptions.tamanos.length > 0 && defaultSel.tamanoIndex === null;

    return {
      product: directMatch,
      fallbackToModal: requiresModalFallback,
      optionsChanged: false,
      ...details,
    };
  }

  // 3. Compatibilidad con formato compuesto anterior: BASE.T#L#E#X#
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot <= 0) return null;

  const baseCandidate = cleaned.slice(0, lastDot);
  const suffix = cleaned.slice(lastDot + 1);
  if (!suffix) return null;

  const product = findProductByBaseSku(baseCandidate);
  if (!product) return null;

  if (suffix === 'NONE') {
    const emptySel = { tamanoIndex: null, lecheIndex: null, extraIndices: [] };
    return {
      product,
      fallbackToModal: false,
      optionsChanged: false,
      ...calculateCustomizedDetails(product, emptySel),
    };
  }

  const suffixRegex = /^(?:T(\d+))?(?:L(\d+))?(?:E(\d+(?:X\d+)*))?$/;
  const match = suffix.match(suffixRegex);
  if (!match) return null;

  const parsed = parseProductOptions(product);
  const tamanoIndex = match[1] !== undefined ? parseInt(match[1], 10) : null;
  const lecheIndex = match[2] !== undefined ? parseInt(match[2], 10) : null;
  const extraIndices = match[3] ? match[3].split('X').map((n) => parseInt(n, 10)) : [];

  const tamanoValid = tamanoIndex === null || Boolean(parsed.tamanos[tamanoIndex]);
  const lecheValid = lecheIndex === null || Boolean(parsed.leches[lecheIndex]);
  const extrasValid = extraIndices.every((idx) => Boolean(parsed.extras[idx]));

  if (!tamanoValid || !lecheValid || !extrasValid) {
    const defaultSel = getDefaultSelectionForProduct(product);
    return {
      product,
      fallbackToModal: true,
      optionsChanged: true,
      ...calculateCustomizedDetails(product, defaultSel),
    };
  }

  const selection = { tamanoIndex, lecheIndex, extraIndices };
  return {
    product,
    fallbackToModal: false,
    optionsChanged: false,
    ...calculateCustomizedDetails(product, selection),
  };
};