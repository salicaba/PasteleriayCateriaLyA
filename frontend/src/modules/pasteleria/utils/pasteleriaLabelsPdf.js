// frontend/src/modules/pasteleria/utils/pasteleriaLabelsPdf.js
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import logoLya from '../../../assets/logo.jpeg';

// ==========================================
// 🧩 CONFIGURACIÓN DE HOJA TAMAÑO CARTA (mm)
// Homologada 1:1 con SkuLabelsManagerModal de Cafetería
// ==========================================
export const LETTER_W = 215.9;
export const LETTER_H = 279.4;

export const PASTELERIA_LABEL_PRESETS = {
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
// 🛠️ NORMALIZADORES DE DATOS DE PEDIDO
// ==========================================
export const normalizeStringArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item : item?.nombre || item?.name || item?.label || ''))
      .map((s) => String(s || '').trim())
      .filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return normalizeStringArray(parsed);
    } catch {
      // Texto plano normal
    }
    return [trimmed];
  }
  return [];
};

export const toLocalDateKey = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const formatShortDeliveryDate = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const mon = monthNames[d.getMonth()];
  const hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `${day} ${mon} · ${h12}:${mins} ${ampm}`;
};

export const extractOrderLabelMeta = (pedido) => {
  const categorias = normalizeStringArray(pedido?.categoria);
  const tamanos = normalizeStringArray(pedido?.porciones);
  const sabores = normalizeStringArray(pedido?.saborPan);

  const costoTotal = Number(pedido?.costoTotal) || 0;
  const abonos = Array.isArray(pedido?.abonos) ? pedido.abonos : [];
  const totalPagado = abonos.reduce((sum, ab) => sum + (Number(ab?.monto) || 0), 0);
  const restante = Math.max(0, Number((costoTotal - totalPagado).toFixed(2)));
  const isPaid = restante <= 0.009;
  const isVitrina = pedido?.tipoPedido === 'VITRINA';

  const categoriaText = categorias.join(' / ') || 'Pastelería';
  const tamanoText = tamanos.join(' / ');
  const saboresText = sabores.join(' / ');

  const summaryParts = [];
  if (tamanoText) summaryParts.push(`Tam: ${tamanoText}`);
  if (saboresText) summaryParts.push(`Sab: ${saboresText}`);
  if (summaryParts.length === 0 && categoriaText) summaryParts.push(categoriaText);

  const paymentLabel = isPaid ? 'PAGADO' : `RESTA $${restante.toFixed(0)}`;

  return {
    id: String(pedido?.id || '').trim().toUpperCase(),
    cliente: String(pedido?.cliente || 'Público General').trim(),
    categorias,
    categoriaText,
    tamanos,
    tamanoText,
    sabores,
    saboresText,
    summaryText: summaryParts.join(' · '),
    costoTotal,
    totalPagado,
    restante,
    isPaid,
    isVitrina,
    paymentLabel,
    fechaEntregaText: formatShortDeliveryDate(pedido?.fechaEntrega),
    fechaEntregaKey: toLocalDateKey(pedido?.fechaEntrega),
    etiquetaImpresa: Boolean(pedido?.etiquetaImpresa),
    estado: pedido?.estado || 'pendiente',
  };
};

// ==========================================
// 🎨 HELPERS GRÁFICOS PARA PDF DE ALTA RESOLUCIÓN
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

// Sanitiza caracteres fuera de Latin-1 que jsPDF Helvetica no renderiza
const pdfSafeText = (text) =>
  String(text || '')
    .replace(/[•·]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();

// ==========================================
// 📄 GENERADOR DE PDF MULTIPÁGINA (HOJA CARTA)
// items: [{ pedido, qty }]
// ==========================================
export const downloadPasteleriaLabelsPdf = async (
  items = [],
  {
    presetKey = 'medium',
    labelTheme = 'lya',
    showPrice = true,
    showPaymentStatus = true,
    showCutGuides = true,
    filePrefix = 'Etiquetas-Pasteleria-Lya',
  } = {}
) => {
  const preset = PASTELERIA_LABEL_PRESETS[presetKey] || PASTELERIA_LABEL_PRESETS.medium;
  const isLya = labelTheme === 'lya';

  const expanded = [];
  const barcodeCache = {};

  for (const entry of items) {
    const pedido = entry?.pedido || entry;
    const qty = Math.max(1, parseInt(entry?.qty ?? 1, 10) || 1);
    const meta = extractOrderLabelMeta(pedido);
    if (!meta.id) continue;

    if (!barcodeCache[meta.id]) {
      barcodeCache[meta.id] = buildBarcodeDataUrl(meta.id);
    }
    for (let i = 0; i < qty; i++) {
      expanded.push(meta);
    }
  }

  if (expanded.length === 0) {
    throw new Error('No hay etiquetas válidas para generar.');
  }

  const logoBorderHex = isLya ? '#78350F' : '#111827';
  const circularLogo = await buildCircularLogoDataUrl(logoLya, logoBorderHex);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const cellW = (LETTER_W - preset.marginX * 2 - preset.gapX * (preset.cols - 1)) / preset.cols;
  const cellH = (LETTER_H - preset.marginY * 2 - preset.gapY * (preset.rows - 1)) / preset.rows;
  const perPage = preset.cols * preset.rows;
  const totalPages = Math.ceil(expanded.length / perPage);

  expanded.forEach((meta, globalIndex) => {
    if (globalIndex > 0 && globalIndex % perPage === 0) {
      doc.addPage('letter', 'portrait');
    }

    const indexOnPage = globalIndex % perPage;
    const col = indexOnPage % preset.cols;
    const row = Math.floor(indexOnPage / preset.cols);

    const x = preset.marginX + col * (cellW + preset.gapX);
    const y = preset.marginY + row * (cellH + preset.gapY);

    // 1. Fondo y líneas de recorte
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

    const padX = presetKey === 'large' ? 3.5 : 2.2;
    const padY = presetKey === 'compact' ? 1.4 : presetKey === 'medium' ? 2.0 : 2.4;
    const innerX = x + padX;
    const innerW = cellW - padX * 2;

    // 2. Cabecera: Logo circular + Marca/Origen + Nombre Cliente + Precio Total
    const logoMm = presetKey === 'large' ? 9.8 : presetKey === 'medium' ? 7.6 : 5.8;
    if (circularLogo) {
      doc.addImage(circularLogo, 'PNG', innerX, y + padY, logoMm, logoMm);
    }

    const priceStr = `$${meta.costoTotal.toFixed(2)}`;
    const priceFontSize = presetKey === 'large' ? 10.0 : presetKey === 'medium' ? 8.0 : 6.7;

    let priceBoxW = 0;
    if (showPrice) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(priceFontSize);
      priceBoxW = doc.getTextWidth(priceStr) + 2.8;
      const priceBoxH = presetKey === 'large' ? 5.2 : presetKey === 'medium' ? 4.2 : 3.6;
      const px = x + cellW - padX - priceBoxW;
      const py = y + padY + 0.2;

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
      doc.text(priceStr, px + priceBoxW / 2, py + priceBoxH * 0.73, { align: 'center' });
    }

    const textStartX = innerX + logoMm + 1.6;
    const textMaxW = Math.max(12, innerW - logoMm - 2.0 - (showPrice ? priceBoxW + 1.4 : 0));

    // Sub-cabecera: VITRINA o Categoría + Fecha corta
    const brandSize = presetKey === 'large' ? 6.5 : presetKey === 'medium' ? 5.2 : 4.6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(brandSize);

    const topMetaText = meta.isVitrina
      ? pdfSafeText(`VITRINA - ${meta.categoriaText}`)
      : pdfSafeText(
          presetKey === 'large' && meta.fechaEntregaText
            ? `${meta.categoriaText} - ${meta.fechaEntregaText}`
            : `Lya Pasteleria - ${meta.categoriaText}`
        );

    if (meta.isVitrina) {
      doc.setTextColor(isLya ? 180 : 17, isLya ? 83 : 24, isLya ? 9 : 39);
    } else if (isLya) {
      doc.setTextColor(120, 53, 15);
    } else {
      doc.setTextColor(107, 114, 128);
    }
    const topMetaLines = doc.splitTextToSize(topMetaText, textMaxW);
    doc.text(topMetaLines[0] || 'Lya Pasteleria', textStartX, y + padY + (presetKey === 'compact' ? 1.8 : 2.3));

    // Nombre del cliente / etiqueta vitrina
    const nameFontSize = presetKey === 'large' ? 9.5 : presetKey === 'medium' ? 7.6 : 6.4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(nameFontSize);
    if (isLya) doc.setTextColor(62, 39, 35);
    else doc.setTextColor(17, 24, 39);

    const clienteClean = pdfSafeText(meta.cliente || 'Publico General');
    const maxNameLines = presetKey === 'compact' ? 1 : 2;
    let nameLines = doc.splitTextToSize(clienteClean, textMaxW);
    if (nameLines.length > maxNameLines) {
      const last = nameLines[maxNameLines - 1];
      nameLines = [
        ...nameLines.slice(0, maxNameLines - 1),
        `${last.slice(0, Math.max(1, last.length - 2))}...`,
      ];
    }

    const lineStep = presetKey === 'large' ? 3.6 : presetKey === 'medium' ? 2.8 : 2.2;
    const nameY = y + padY + (presetKey === 'compact' ? 4.1 : presetKey === 'medium' ? 4.9 : 5.7);
    nameLines.forEach((line, idx) => {
      doc.text(line, textStartX, nameY + idx * lineStep);
    });

    let cursorY =
      y + padY + Math.max(logoMm + 0.8, nameY - (y + padY) + nameLines.length * lineStep - 0.2);

    // 3. Franja de Tamaño y Sabores
    const detailLinesRaw = [];
    if (presetKey === 'compact') {
      detailLinesRaw.push(pdfSafeText(meta.summaryText));
    } else {
      if (meta.tamanoText) detailLinesRaw.push(pdfSafeText(`Tamano: ${meta.tamanoText}`));
      if (meta.saboresText) detailLinesRaw.push(pdfSafeText(`Sabores: ${meta.saboresText}`));
      if (detailLinesRaw.length === 0) detailLinesRaw.push(pdfSafeText(meta.categoriaText));
    }

    const subFontSize = presetKey === 'large' ? 7.2 : presetKey === 'medium' ? 5.9 : 5.1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(subFontSize);

    const renderedDetailLines = [];
    const maxDetailLines = presetKey === 'compact' ? 1 : 2;
    for (const rawLine of detailLinesRaw) {
      if (renderedDetailLines.length >= maxDetailLines) break;
      const split = doc.splitTextToSize(rawLine, innerW - 2.6);
      let line = split[0] || rawLine;
      if (split.length > 1) {
        line = `${line.slice(0, Math.max(1, line.length - 2))}...`;
      }
      renderedDetailLines.push(line);
    }

    const detailLineH = presetKey === 'large' ? 3.5 : presetKey === 'medium' ? 2.8 : 2.7;
    const pillPadV = presetKey === 'compact' ? 0.45 : 0.85;
    const pillH = renderedDetailLines.length * detailLineH + pillPadV * 2;

    if (isLya) doc.setFillColor(241, 230, 214);
    else doc.setFillColor(243, 244, 246);
    doc.roundedRect(innerX, cursorY, innerW, pillH, 1.0, 1.0, 'F');

    if (isLya) doc.setTextColor(109, 59, 26);
    else doc.setTextColor(55, 65, 81);

    renderedDetailLines.forEach((line, idx) => {
      doc.text(line, innerX + 1.3, cursorY + pillPadV + detailLineH * (idx + 0.76));
    });

    cursorY += pillH + (presetKey === 'compact' ? 0.7 : 1.0);

    // 4. Código de barras sobre fondo blanco puro (máximo contraste para pistola)
    const footerAreaH = presetKey === 'large' ? 4.3 : presetKey === 'medium' ? 3.6 : 3.0;
    const barcodeBoxY = cursorY;
    const barcodeBoxH = Math.max(7.0, y + cellH - padY - footerAreaH - barcodeBoxY);

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(innerX, barcodeBoxY, innerW, barcodeBoxH, 1.2, 1.2, 'F');

    const barcodeAsset = barcodeCache[meta.id];
    if (barcodeAsset?.dataUrl) {
      const innerPad = 0.6;
      const availW = innerW - innerPad * 2;
      const availH = barcodeBoxH - innerPad * 2;

      let drawW = availW;
      let drawH = drawW / barcodeAsset.ratio;
      if (drawH > availH) {
        drawH = availH;
        drawW = Math.min(availW, drawH * barcodeAsset.ratio);
      }
      const finalW = Math.min(availW, Math.max(drawW, availW * 0.85));
      const bx = innerX + (innerW - finalW) / 2;
      const by = barcodeBoxY + (barcodeBoxH - drawH) / 2;

      doc.addImage(barcodeAsset.dataUrl, 'PNG', bx, by, finalW, drawH);
    }

    // 5. Pie: Folio PED-... + Estado de pago (PAGADO / RESTA)
    const skuFontSize = presetKey === 'large' ? 8.2 : presetKey === 'medium' ? 6.8 : 5.7;
    const footerY = y + cellH - padY - 0.5;

    if (showPaymentStatus) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(skuFontSize);
      if (isLya) doc.setTextColor(93, 64, 55);
      else doc.setTextColor(31, 41, 55);
      doc.text(meta.id, innerX + 0.5, footerY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(presetKey === 'large' ? 7.2 : presetKey === 'medium' ? 5.9 : 5.1);
      if (meta.isPaid) {
        doc.setTextColor(isLya ? 5 : 17, isLya ? 122 : 24, isLya ? 85 : 39);
      } else {
        doc.setTextColor(isLya ? 185 : 17, isLya ? 28 : 24, isLya ? 28 : 39);
      }
      doc.text(pdfSafeText(meta.paymentLabel), x + cellW - padX - 0.5, footerY, { align: 'right' });
    } else {
      doc.setFont('courier', 'bold');
      doc.setFontSize(skuFontSize);
      if (isLya) doc.setTextColor(93, 64, 55);
      else doc.setTextColor(31, 41, 55);
      doc.text(meta.id, x + cellW / 2, footerY, { align: 'center' });
    }
  });

  const themeSlug = isLya ? 'ColorLya' : 'AhorroTinta';
  doc.save(`${filePrefix}-Carta-${expanded.length}etiquetas-${themeSlug}.pdf`);

  return {
    totalLabels: expanded.length,
    totalPages,
  };
};