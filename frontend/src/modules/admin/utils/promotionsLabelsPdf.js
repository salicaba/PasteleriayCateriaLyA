// frontend/src/modules/admin/utils/promotionsLabelsPdf.js
import { jsPDF } from 'jspdf';
import logoLya from '../../../assets/logo.jpeg';

// ==========================================
// 🧩 CONFIGURACIÓN DE HOJA TAMAÑO CARTA (mm)
// Homologada con Cuentas, QRs y Etiquetas Lya
// ==========================================
export const LETTER_W = 215.9;
export const LETTER_H = 279.4;

export const PROMO_LABEL_PRESETS = {
  poster: {
    id: 'poster',
    label: 'Cartel (1 / hoja)',
    shortLabel: '1 / hoja',
    usageHint: 'Mostrador / Pared',
    orientation: 'portrait',
    pageW: LETTER_W,
    pageH: LETTER_H,
    cols: 1,
    rows: 1,
    marginX: 11,
    marginY: 11,
    gapX: 0,
    gapY: 0,
  },
  tent: {
    id: 'tent',
    label: 'Mesas (2 / hoja)',
    shortLabel: '2 / hoja',
    usageHint: 'Parador en Mesa',
    orientation: 'landscape',
    pageW: LETTER_H,
    pageH: LETTER_W,
    cols: 2,
    rows: 1,
    marginX: 8,
    marginY: 9,
    gapX: 8,
    gapY: 0,
  },
  medium: {
    id: 'medium',
    label: 'Tarjetón (4 / hoja)',
    shortLabel: '4 / hoja',
    usageHint: 'Recortable',
    orientation: 'portrait',
    pageW: LETTER_W,
    pageH: LETTER_H,
    cols: 2,
    rows: 2,
    marginX: 8,
    marginY: 9,
    gapX: 6,
    gapY: 6,
  },
};

// ==========================================
// 📜 REGLAS ACTUALIZADAS (HOMOLOGADAS CON POS Y MENÚ QR)
// ==========================================
export const PROMO_PILLARS = [
  {
    num: '1',
    colorHex: '#e11d48',
    colorRgb: [225, 29, 72],
    title: 'Mismo Color = Combinables',
    text: 'Si varios productos tienen una etiqueta del mismo color y la misma promoción, puedes combinarlos entre sí (incluso si son productos distintos) para completar la promoción.',
    shortText: 'Productos con etiqueta del mismo color se pueden combinar entre sí para completar la promoción.',
  },
  {
    num: '2',
    colorHex: '#2563eb',
    colorRgb: [37, 99, 235],
    title: 'Pide con Mesero o por QR',
    text: 'Puedes ordenar directamente con nuestro personal o desde el menú digital de tu mesa; en ambos casos el sistema aplicará tus promociones de forma automática.',
    shortText: 'Ordena con mesero o desde el menú QR: las promos se aplican automáticamente en ambos.',
  },
  {
    num: '3',
    colorHex: '#7c3aed',
    colorRgb: [124, 58, 237],
    title: 'Estrictamente por Cuenta',
    text: 'Las promociones de productos (2x1, 3x2, Combos o Regalos) se calculan dentro de tu misma cuenta mientras siga sin pagar, incluso si agregas productos en varias rondas. Cuentas separadas no se suman entre sí.',
    shortText: 'Aplican dentro de tu misma cuenta sin pagar, incluso en varias rondas. Cuentas separadas no se suman.',
  },
  {
    num: '4',
    colorHex: '#059669',
    colorRgb: [5, 150, 105],
    title: 'Descuento por Ticket / Cuenta',
    text: 'Cuando hay una promoción por monto mínimo de ticket, suma cualquier producto del menú dentro de tu misma cuenta y al llegar a la meta se descuenta automáticamente.',
    shortText: 'Suma cualquier producto del menú en tu misma cuenta; al llegar a la meta se descuenta solo.',
  },
];

export const PROMO_WARNING_RULES = [
  {
    tag: 'NO',
    tagRgb: [180, 83, 9],
    title: 'Unir cuentas NO desbloquea promos de productos',
    titleColorLya: '#78350F',
    titleColorInk: '#b45309',
    titleRgbLya: [120, 53, 15],
    titleRgbInk: [180, 83, 9],
    borderRgb: [235, 200, 145],
    text: 'Si dos cuentas separadas pidieron productos por su lado y al final deciden unir sus cuentas, no se activarán promos como 2x1, 3x2, Combos o Regalos. Además, si una cuenta que se va a unir ya tenía una promo aplicada, esta se romperá y pasará a precio normal.',
    shortText: 'Unir cuentas separadas no activa 2x1, 3x2, Combos ni Regalos, y rompe promos activas de la cuenta unida.',
  },
  {
    tag: 'SÍ',
    tagRgb: [4, 120, 87],
    title: 'Única excepción al unir: Descuento por Ticket',
    titleColorLya: '#047857',
    titleColorInk: '#047857',
    titleRgbLya: [4, 120, 87],
    titleRgbInk: [4, 120, 87],
    borderRgb: [167, 243, 208],
    text: 'La única promoción que sí se activa o actualiza al unir cuentas (o al pasar productos a una misma cuenta) es la de Descuento por Ticket, ya que evalúa el total acumulado en dinero de la cuenta final.',
    shortText: 'Al unir cuentas solo aplica o se actualiza el Descuento por Ticket sobre el total acumulado final.',
  },
  {
    tag: '!',
    tagRgb: [190, 18, 60],
    title: 'Mover un producto individual a otra cuenta',
    titleColorLya: '#be123c',
    titleColorInk: '#be123c',
    titleRgbLya: [190, 18, 60],
    titleRgbInk: [190, 18, 60],
    borderRgb: [253, 210, 220],
    text: 'Si solicitas trasladar un producto con beneficio a otra cuenta distinta, pierde la promoción y se cobra a precio normal. Si se mueve el producto base que sostenía una promo, el regalo o descuento en la cuenta original también se anulará.',
    shortText: 'Mover un producto con promo o su producto base a otra cuenta anula el beneficio y pasa a precio normal.',
  },
  {
    tag: '!',
    tagRgb: [190, 18, 60],
    title: 'Quitar, cancelar o falta de stock',
    titleColorLya: '#be123c',
    titleColorInk: '#be123c',
    titleRgbLya: [190, 18, 60],
    titleRgbInk: [190, 18, 60],
    borderRgb: [253, 210, 220],
    text: 'Si se resta, elimina o cancela alguno de los artículos base que activaban una promoción, el descuento o regalo se anula automáticamente. Todas las promociones están sujetas a disponibilidad de inventario.',
    shortText: 'Eliminar o cancelar artículos base anula la promoción automáticamente. Sujeto a disponibilidad.',
  },
];

// ==========================================
// 🔎 HELPERS DE FORMATO DE PROMOCIONES
// ==========================================
export const isPromoActiveFlag = (promo) => {
  const rawActive = promo?.isActive ?? promo?.is_active ?? promo?.status;
  return rawActive === true || rawActive === 1 || rawActive === 'true' || rawActive === '1';
};

export const parsePromoDays = (promo) => {
  const daysRaw = promo?.validDays ?? promo?.valid_days;
  if (Array.isArray(daysRaw)) return daysRaw.map(Number).filter((n) => !Number.isNaN(n));
  if (typeof daysRaw === 'string') {
    try {
      const parsed = JSON.parse(daysRaw);
      if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => !Number.isNaN(n));
    } catch {
      return daysRaw
        .replace(/[\[\]]/g, '')
        .split(',')
        .filter(Boolean)
        .map((n) => Number(n.trim()))
        .filter((n) => !Number.isNaN(n));
    }
  }
  return [];
};

export const formatPromoDaysShort = (promo) => {
  const days = parsePromoDays(promo);
  if (days.length === 0 || days.length === 7) return 'Todos los días';
  const order = [1, 2, 3, 4, 5, 6, 0];
  const labels = { 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb', 0: 'Dom' };
  const activeOrdered = order.filter((d) => days.includes(d));
  return activeOrdered.map((d) => labels[d]).join(', ');
};

export const getPromoTypeLabel = (type) => {
  const map = {
    NxM: 'Volumen (NxM)',
    FIXED: 'Rebaja Directa',
    NTH_FIXED: 'Unidad Adicional',
    COMBO: 'Combo Armado',
    BOGO: 'Compra y Llévate',
    TICKET_DISCOUNT: 'Descuento en Ticket',
  };
  return map[type] || 'Promoción';
};

export const getPromoShortLabel = (promo) => {
  if (!promo) return 'Promo';
  const type = promo.type;
  const disc = Number(promo.discountValue ?? promo.discount_value ?? 0);
  if (type === 'TICKET_DISCOUNT') {
    const isPct = (promo.discountType || promo.discount_type) === 'PERCENTAGE';
    return isPct ? `-${disc}% en Ticket` : `-$${disc.toFixed(0)} en Ticket`;
  }
  if (type === 'NxM') return `${promo.buyQty || promo.buy_qty || 3}x${promo.payQty || promo.pay_qty || 2}`;
  if (type === 'FIXED') return `-$${disc.toFixed(0)} OFF`;
  if (type === 'NTH_FIXED') return `${promo.buyQty || promo.buy_qty || 2}ª con -$${disc.toFixed(0)}`;
  if (type === 'COMBO') return `Combo $${disc.toFixed(0)}`;
  if (type === 'BOGO') return `Compra ${promo.buyQty || 1}, Llévate ${promo.payQty || 1}`;
  return promo.name || 'Promo';
};

export const getPromoRuleText = (promo) => {
  if (!promo) return '';
  const type = promo.type;
  const disc = Number(promo.discountValue ?? promo.discount_value ?? 0);
  if (type === 'TICKET_DISCOUNT') {
    const minAmount = Number(promo.minTicketAmount ?? promo.min_ticket_amount ?? 0);
    const isPct = (promo.discountType || promo.discount_type) === 'PERCENTAGE';
    const benefit = isPct ? `${disc}% de descuento` : `$${disc.toFixed(2)} de descuento`;
    return minAmount > 0
      ? `Al acumular $${minAmount.toFixed(2)} o más en tu cuenta, recibes automáticamente ${benefit}.`
      : `Recibes automáticamente ${benefit} sobre el total de tu cuenta.`;
  }
  if (type === 'NxM') {
    const buy = promo.buyQty || promo.buy_qty || 3;
    const pay = promo.payQty || promo.pay_qty || 2;
    return `Lleva ${buy} productos participantes en tu cuenta y paga solo ${pay}.`;
  }
  if (type === 'FIXED') {
    return `Descuento directo de $${disc.toFixed(2)} en cada unidad participante.`;
  }
  if (type === 'NTH_FIXED') {
    const nth = promo.buyQty || promo.buy_qty || 2;
    return `Al llevar ${nth} unidades del grupo, la ${nth}ª recibe $${disc.toFixed(2)} de descuento.`;
  }
  if (type === 'COMBO') {
    return `Lleva todos los productos del paquete en tu cuenta por un precio cerrado de $${disc.toFixed(2)}.`;
  }
  if (type === 'BOGO') {
    const buy = promo.buyQty || promo.buy_qty || 1;
    const pay = promo.payQty || promo.pay_qty || 1;
    const rewardText = disc <= 0 ? 'GRATIS' : `por $${disc.toFixed(2)} c/u`;
    return `Compra ${buy} producto(s) participante(s) y llévate ${pay} de recompensa ${rewardText}.`;
  }
  return 'Promoción especial activa.';
};

export const getPromoProductNames = (promo, products = []) => {
  if (!promo || promo.type === 'TICKET_DISCOUNT') return [];
  const rawIds =
    Array.isArray(promo.applyToProducts) && promo.applyToProducts.length > 0
      ? promo.applyToProducts
      : promo.productId || promo.product_id
        ? [promo.productId || promo.product_id]
        : [];
  const idSet = new Set(rawIds.map((id) => String(id).toLowerCase()));
  return products
    .filter((p) => idSet.has(String(p.id).toLowerCase()))
    .map((p) => p.nombre || p.name || 'Producto');
};

export const getPromoRewardNames = (promo, products = []) => {
  if (!promo || promo.type !== 'BOGO') return [];
  const rawIds = Array.isArray(promo.rewardProducts) ? promo.rewardProducts : [];
  const idSet = new Set(rawIds.map((id) => String(id).toLowerCase()));
  return products
    .filter((p) => idSet.has(String(p.id).toLowerCase()))
    .map((p) => p.nombre || p.name || 'Producto');
};

export const getPromoAccentHex = (type, isLya) => {
  if (!isLya) return '#1f2937';
  const palette = {
    NxM: '#7c3aed',
    BOGO: '#059669',
    FIXED: '#e11d48',
    NTH_FIXED: '#2563eb',
    COMBO: '#d97706',
    TICKET_DISCOUNT: '#047857',
  };
  return palette[type] || '#78350f';
};

const getPromoAccentRgb = (type, isLya) => {
  if (!isLya) return [31, 41, 55];
  const palette = {
    NxM: [124, 58, 237],
    BOGO: [5, 150, 105],
    FIXED: [225, 29, 72],
    NTH_FIXED: [37, 99, 235],
    COMBO: [217, 119, 6],
    TICKET_DISCOUNT: [4, 120, 87],
  };
  return palette[type] || [120, 53, 15];
};

const getPromoSoftTintRgb = (type, isLya) => {
  if (!isLya) return [243, 244, 246];
  const palette = {
    NxM: [245, 243, 255],
    BOGO: [236, 253, 245],
    FIXED: [255, 241, 242],
    NTH_FIXED: [239, 246, 255],
    COMBO: [255, 251, 235],
    TICKET_DISCOUNT: [236, 253, 245],
  };
  return palette[type] || [250, 246, 240];
};

const getPromoBorderTintRgb = (type, isLya) => {
  if (!isLya) return [209, 213, 219];
  const palette = {
    NxM: [221, 214, 254],
    BOGO: [167, 243, 208],
    FIXED: [254, 205, 211],
    NTH_FIXED: [191, 219, 254],
    COMBO: [253, 230, 138],
    TICKET_DISCOUNT: [167, 243, 208],
  };
  return palette[type] || [226, 206, 182];
};

// ==========================================
// 🎨 HELPERS GRÁFICOS VECTORIALES PARA PDF
// ==========================================
const buildCircularLogoDataUrl = (src, borderHex) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 260;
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

const pdfSafeText = (text) =>
  String(text || '')
    .replace(/[•·]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();

const drawFittedLines = (
  doc,
  rawText,
  x,
  y,
  maxW,
  maxH,
  {
    startSize = 8,
    minSize = 4.6,
    step = 0.3,
    lineRatio = 1.28,
    fontStyle = 'normal',
    colorRgb = [55, 65, 81],
    align = 'left',
  } = {}
) => {
  const safe = pdfSafeText(rawText);
  if (!safe || maxW <= 4 || maxH <= 2) return y;

  doc.setFont('helvetica', fontStyle);
  doc.setTextColor(...colorRgb);

  let fontSize = startSize;
  let lines = [];
  let lineH = 0;

  while (fontSize >= minSize) {
    doc.setFontSize(fontSize);
    lineH = (fontSize * 0.352778) * lineRatio;
    lines = doc.splitTextToSize(safe, maxW);
    if (lines.length * lineH <= maxH) break;
    fontSize = Number((fontSize - step).toFixed(2));
  }

  const finalSize = Math.max(minSize, fontSize);
  doc.setFontSize(finalSize);
  lineH = (finalSize * 0.352778) * lineRatio;
  lines = doc.splitTextToSize(safe, maxW);

  const maxLines = Math.max(1, Math.floor(maxH / lineH));
  const clipped = lines.slice(0, maxLines);
  if (lines.length > maxLines && clipped.length > 0) {
    const last = clipped[clipped.length - 1];
    clipped[clipped.length - 1] = last.length > 3 ? `${last.slice(0, -3).trim()}...` : last;
  }

  const drawX = align === 'center' ? x + maxW / 2 : x;
  let cy = y + lineH * 0.78;
  clipped.forEach((line) => {
    doc.text(line, drawX, cy, align === 'center' ? { align: 'center' } : undefined);
    cy += lineH;
  });

  return cy;
};

// ==========================================
// 🏷️ DIBUJADOR DE PASTILLAS / CHIPS DE PRODUCTOS
// ==========================================
const layoutChipsRows = (doc, labels, { maxW, fontSize, padX, dotSpace, gapX, maxRows = 4 }) => {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);

  const safeLabels = labels.map(pdfSafeText).filter(Boolean);
  const rows = [];
  let currentRow = [];
  let currentW = 0;
  let overflowCount = 0;

  for (let i = 0; i < safeLabels.length; i++) {
    const label = safeLabels[i];
    const maxChipTextW = Math.max(10, maxW - padX * 2 - dotSpace);
    const trimmed = doc.splitTextToSize(label, maxChipTextW)[0] || label;
    const chipW = Math.min(maxW, doc.getTextWidth(trimmed) + padX * 2 + dotSpace);
    const needed = currentRow.length > 0 ? gapX + chipW : chipW;

    if (currentW + needed <= maxW || currentRow.length === 0) {
      currentRow.push({ text: trimmed, w: chipW });
      currentW += needed;
    } else {
      if (rows.length + 1 >= maxRows) {
        overflowCount = safeLabels.length - i;
        break;
      }
      rows.push(currentRow);
      currentRow = [{ text: trimmed, w: chipW }];
      currentW = chipW;
    }
  }

  if (currentRow.length > 0) rows.push(currentRow);

  if (overflowCount > 0 && rows.length > 0) {
    const lastRow = rows[rows.length - 1];
    const moreText = `+${overflowCount} más`;
    const moreW = doc.getTextWidth(moreText) + padX * 2;
    let rowUsed = lastRow.reduce((s, c, idx) => s + c.w + (idx > 0 ? gapX : 0), 0);

    while (lastRow.length > 1 && rowUsed + gapX + moreW > maxW) {
      const removed = lastRow.pop();
      overflowCount += 1;
      rowUsed -= removed.w + gapX;
    }

    const finalMoreText = `+${overflowCount} más`;
    const finalMoreW = Math.min(maxW, doc.getTextWidth(finalMoreText) + padX * 2);
    lastRow.push({ text: finalMoreText, w: finalMoreW, isMore: true });
  }

  return rows;
};

const drawProductChips = (
  doc,
  labels,
  {
    x,
    y,
    maxW,
    maxH,
    fontSize = 7.4,
    chipH = 5.4,
    gapX = 1.8,
    gapY = 1.6,
    padX = 2.4,
    fillRgb = [255, 255, 255],
    borderRgb = [220, 200, 180],
    textRgb = [52, 33, 28],
    dotRgb = null,
    centerRows = false,
    dryRun = false,
  }
) => {
  if (!Array.isArray(labels) || labels.length === 0 || maxW <= 8 || maxH < chipH) {
    return { height: 0, rowCount: 0 };
  }

  const maxRows = Math.max(1, Math.floor((maxH + gapY) / (chipH + gapY)));
  const dotRadius = dotRgb ? Math.max(0.55, chipH * 0.14) : 0;
  const dotSpace = dotRgb ? dotRadius * 2 + 1.5 : 0;

  const rows = layoutChipsRows(doc, labels, {
    maxW,
    fontSize,
    padX,
    dotSpace,
    gapX,
    maxRows,
  });

  if (dryRun) {
    return {
      height: rows.length * chipH + Math.max(0, rows.length - 1) * gapY,
      rowCount: rows.length,
    };
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);

  rows.forEach((row, rIdx) => {
    const rowTotalW = row.reduce((s, c, idx) => s + c.w + (idx > 0 ? gapX : 0), 0);
    let cx = centerRows ? x + Math.max(0, (maxW - rowTotalW) / 2) : x;
    const cy = y + rIdx * (chipH + gapY);

    row.forEach((chip) => {
      const r = Math.min(chipH / 2, chip.w / 2);
      if (chip.isMore) {
        doc.setFillColor(...borderRgb);
        doc.roundedRect(cx, cy, chip.w, chipH, r, r, 'F');
        doc.setTextColor(...textRgb);
        doc.text(chip.text, cx + chip.w / 2, cy + chipH * 0.68, { align: 'center' });
      } else {
        doc.setFillColor(...fillRgb);
        doc.setDrawColor(...borderRgb);
        doc.setLineWidth(0.25);
        doc.roundedRect(cx, cy, chip.w, chipH, r, r, 'FD');

        let tx = cx + padX;
        if (dotRgb) {
          doc.setFillColor(...dotRgb);
          doc.circle(tx + dotRadius, cy + chipH / 2, dotRadius, 'F');
          tx += dotSpace;
        }

        doc.setTextColor(...textRgb);
        doc.text(chip.text, tx, cy + chipH * 0.68);
      }

      cx += chip.w + gapX;
    });
  });

  return {
    height: rows.length * chipH + Math.max(0, rows.length - 1) * gapY,
    rowCount: rows.length,
  };
};

// ==========================================
// 🧩 CABECERA Y PIE COMPARTIDOS DE TARJETA
// ==========================================
const drawCardHeader = (
  doc,
  { x, y, w, presetKey, isLya, circularLogo, title, subtitle, badgeText }
) => {
  const isPoster = presetKey === 'poster';
  const isTent = presetKey === 'tent';

  const logoMm = isPoster ? 16.5 : isTent ? 11.8 : 8.2;
  if (circularLogo) {
    doc.addImage(circularLogo, 'PNG', x, y, logoMm, logoMm);
  }

  const badgeFont = isPoster ? 8.2 : isTent ? 6.6 : 5.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(badgeFont);
  const safeBadge = pdfSafeText(badgeText);
  const badgeW = safeBadge ? doc.getTextWidth(safeBadge) + (isPoster ? 7 : isTent ? 5.2 : 3.8) : 0;
  const badgeH = isPoster ? 6.8 : isTent ? 5.2 : 4.0;

  if (safeBadge) {
    const bx = x + w - badgeW;
    const by = y + (logoMm - badgeH) / 2;
    if (isLya) doc.setFillColor(120, 53, 15);
    else doc.setFillColor(31, 41, 55);
    doc.roundedRect(bx, by, badgeW, badgeH, badgeH / 2, badgeH / 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(safeBadge, bx + badgeW / 2, by + badgeH * 0.68, { align: 'center' });
  }

  const textX = x + logoMm + (isPoster ? 4.0 : isTent ? 2.8 : 2.0);
  const textMaxW = Math.max(20, w - logoMm - badgeW - (isPoster ? 7.5 : isTent ? 5.5 : 4.0));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 15.5 : isTent ? 11.2 : 7.8);
  if (isLya) doc.setTextColor(62, 39, 35);
  else doc.setTextColor(17, 24, 39);
  const titleLine = doc.splitTextToSize(pdfSafeText(title), textMaxW)[0] || '';
  doc.text(titleLine, textX, y + logoMm * 0.44);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 9.4 : isTent ? 7.0 : 5.2);
  if (isLya) doc.setTextColor(120, 53, 15);
  else doc.setTextColor(107, 114, 128);
  const subLine = doc.splitTextToSize(pdfSafeText(subtitle), textMaxW)[0] || '';
  doc.text(subLine, textX, y + logoMm * 0.84);

  const dividerY = y + logoMm + (isPoster ? 3.8 : isTent ? 2.8 : 1.9);
  doc.setDrawColor(isLya ? 222 : 220, isLya ? 198 : 224, isLya ? 167 : 230);
  doc.setLineWidth(0.3);
  doc.line(x, dividerY, x + w, dividerY);

  return dividerY + (isPoster ? 4.2 : isTent ? 3.0 : 2.0);
};

const drawCardFooterNote = (doc, { x, y, w, h, presetKey, isLya, text }) => {
  const isPoster = presetKey === 'poster';
  const isTent = presetKey === 'tent';

  if (isLya) {
    doc.setFillColor(241, 230, 214);
    doc.setDrawColor(222, 198, 167);
  } else {
    doc.setFillColor(243, 244, 246);
    doc.setDrawColor(215, 220, 226);
  }
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, h, 2.0, 2.0, 'FD');

  drawFittedLines(doc, text, x + 2.5, y + 1.0, w - 5.0, h - 1.6, {
    startSize: isPoster ? 8.6 : isTent ? 6.8 : 5.0,
    minSize: 4.2,
    fontStyle: 'bold',
    colorRgb: isLya ? [120, 53, 15] : [55, 65, 81],
    align: 'center',
  });
};

// ==========================================
// 🧾 MODO 1: SOLO REGLAMENTO (4 PILARES + 4 AVISOS)
// ==========================================
const drawRulesOnlyCard = (
  doc,
  { innerX, bodyTop, innerW, bodyBottom, presetKey, isLya }
) => {
  const isPoster = presetKey === 'poster';
  const isTent = presetKey === 'tent';
  const isCompact = presetKey === 'medium';

  const totalH = Math.max(40, bodyBottom - bodyTop);
  const sectionGap = isPoster ? 5.5 : isTent ? 4.0 : 2.6;
  const colGap = isPoster ? 4.0 : isTent ? 2.8 : 2.0;
  const rowGap = isPoster ? 3.5 : isTent ? 2.5 : 1.7;

  // --- SECCIÓN 1: 4 PILARES ---
  const sec1TitleH = isPoster ? 6.2 : isTent ? 4.8 : 3.5;
  const sec1H = totalH * 0.43;
  const pillarsGridH = sec1H - sec1TitleH;
  const pillarW = (innerW - colGap) / 2;
  const pillarH = (pillarsGridH - rowGap) / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 10.4 : isTent ? 8.0 : 5.8);
  if (isLya) doc.setTextColor(120, 53, 15);
  else doc.setTextColor(17, 24, 39);
  doc.text(pdfSafeText('¿CÓMO FUNCIONAN NUESTRAS PROMOCIONES?'), innerX, bodyTop + sec1TitleH * 0.65);

  const pStartY = bodyTop + sec1TitleH;
  PROMO_PILLARS.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const px = innerX + col * (pillarW + colGap);
    const py = pStartY + row * (pillarH + rowGap);

    if (isLya) {
      doc.setFillColor(243, 235, 224);
      doc.setDrawColor(226, 206, 182);
    } else {
      doc.setFillColor(249, 250, 251);
      doc.setDrawColor(220, 224, 230);
    }
    doc.setLineWidth(0.25);
    doc.roundedRect(px, py, pillarW, pillarH, 2.2, 2.2, 'FD');

    const pad = isPoster ? 3.4 : isTent ? 2.5 : 1.6;
    const badgeSize = isPoster ? 5.8 : isTent ? 4.4 : 3.2;

    doc.setFillColor(...(isLya ? p.colorRgb : [31, 41, 55]));
    doc.roundedRect(px + pad, py + pad, badgeSize, badgeSize, 1.1, 1.1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 8.2 : isTent ? 6.5 : 4.8);
    doc.setTextColor(255, 255, 255);
    doc.text(p.num, px + pad + badgeSize / 2, py + pad + badgeSize * 0.72, { align: 'center' });

    const titleX = px + pad + badgeSize + (isPoster ? 2.2 : 1.5);
    const titleMaxW = pillarW - pad * 2 - badgeSize - 2.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 9.2 : isTent ? 7.0 : 5.2);
    if (isLya) doc.setTextColor(62, 39, 35);
    else doc.setTextColor(17, 24, 39);
    const tLines = doc.splitTextToSize(pdfSafeText(p.title), titleMaxW);
    doc.text(tLines[0] || '', titleX, py + pad + badgeSize * 0.72);

    const textY = py + pad + badgeSize + (isPoster ? 1.8 : isTent ? 1.3 : 0.8);
    const availH = py + pillarH - pad - textY;
    drawFittedLines(
      doc,
      isCompact ? p.shortText : p.text,
      px + pad,
      textY,
      pillarW - pad * 2,
      availH,
      {
        startSize: isPoster ? 8.5 : isTent ? 6.7 : 5.0,
        minSize: 4.2,
        fontStyle: 'normal',
        colorRgb: isLya ? [93, 64, 55] : [55, 65, 81],
      }
    );
  });

  // --- SECCIÓN 2: BLOQUE IMPORTANTE DE UNIÓN Y RUPTURA ---
  const warnBoxY = pStartY + pillarsGridH + sectionGap;
  const warnBoxH = Math.max(24, bodyBottom - warnBoxY);

  if (isLya) {
    doc.setFillColor(253, 248, 238);
    doc.setDrawColor(222, 198, 167);
  } else {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(215, 215, 220);
  }
  doc.setLineWidth(0.35);
  doc.roundedRect(innerX, warnBoxY, innerW, warnBoxH, 2.6, 2.6, 'FD');

  const wPad = isPoster ? 3.8 : isTent ? 2.8 : 1.9;
  const warnHeaderH = isPoster ? 6.5 : isTent ? 5.0 : 3.6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 10.0 : isTent ? 7.6 : 5.5);
  if (isLya) doc.setTextColor(120, 53, 15);
  else doc.setTextColor(17, 24, 39);
  doc.text(
    pdfSafeText('IMPORTANTE: UNIÓN DE CUENTAS Y ¿CUÁNDO SE ROMPE UNA PROMO?'),
    innerX + wPad,
    warnBoxY + wPad + warnHeaderH * 0.55
  );

  const wGridY = warnBoxY + wPad + warnHeaderH;
  const wGridW = innerW - wPad * 2;
  const wGridH = warnBoxH - wPad * 2 - warnHeaderH;
  const wCardW = (wGridW - colGap) / 2;
  const wCardH = (wGridH - rowGap) / 2;

  PROMO_WARNING_RULES.forEach((rule, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const rx = innerX + wPad + col * (wCardW + colGap);
    const ry = wGridY + row * (wCardH + rowGap);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...(isLya ? rule.borderRgb : [215, 220, 226]));
    doc.setLineWidth(0.25);
    doc.roundedRect(rx, ry, wCardW, wCardH, 2.0, 2.0, 'FD');

    const pad = isPoster ? 3.0 : isTent ? 2.2 : 1.5;
    const tagW = isPoster ? 6.5 : isTent ? 5.0 : 3.8;
    const tagH = isPoster ? 4.4 : isTent ? 3.4 : 2.6;

    doc.setFillColor(...(isLya ? rule.tagRgb : [31, 41, 55]));
    doc.roundedRect(rx + pad, ry + pad, tagW, tagH, 0.9, 0.9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 6.6 : isTent ? 5.4 : 4.2);
    doc.setTextColor(255, 255, 255);
    doc.text(pdfSafeText(rule.tag), rx + pad + tagW / 2, ry + pad + tagH * 0.72, { align: 'center' });

    const rTitleX = rx + pad + tagW + 1.5;
    const rTitleMaxW = wCardW - pad * 2 - tagW - 1.5;
    const titleEndY = drawFittedLines(
      doc,
      rule.title,
      rTitleX,
      ry + pad - 0.3,
      rTitleMaxW,
      isPoster ? 9.5 : isTent ? 7.5 : 5.4,
      {
        startSize: isPoster ? 8.5 : isTent ? 6.6 : 4.9,
        minSize: 4.2,
        lineRatio: 1.18,
        fontStyle: 'bold',
        colorRgb: isLya ? rule.titleRgbLya : rule.titleRgbInk,
      }
    );

    const textStartY = Math.max(ry + pad + tagH + 1.0, titleEndY + 0.5);
    const availH = ry + wCardH - pad - textStartY;
    drawFittedLines(
      doc,
      isCompact ? rule.shortText : rule.text,
      rx + pad,
      textStartY,
      wCardW - pad * 2,
      availH,
      {
        startSize: isPoster ? 8.2 : isTent ? 6.4 : 4.8,
        minSize: 4.0,
        fontStyle: 'normal',
        colorRgb: [55, 65, 81],
      }
    );
  });
};

// ==========================================
// 🏷️ DIBUJADOR DE LISTA DE PROMOCIONES ACTIVAS
// (Altura natural sin huecos + chips destacados de productos)
// ==========================================
const drawPromosListBlock = (
  doc,
  promos,
  products,
  {
    x,
    y,
    w,
    h,
    presetKey,
    isLya,
    showProducts,
    showDays,
    maxItems = 8,
    centerVertically = false,
  }
) => {
  if (!Array.isArray(promos) || promos.length === 0) {
    drawFittedLines(doc, 'No hay promociones activas configuradas en este momento.', x, y + h / 2 - 4, w, 10, {
      startSize: 9,
      fontStyle: 'bold',
      colorRgb: [120, 120, 130],
      align: 'center',
    });
    return 0;
  }

  const isPoster = presetKey === 'poster';
  const isTent = presetKey === 'tent';
  const visible = promos.slice(0, maxItems);
  const count = visible.length;

  const useTwoCols =
    (isPoster && count >= 3) ||
    (isTent && count >= 4) ||
    (presetKey === 'medium' && count >= 4);
  const cols = useTwoCols ? 2 : 1;
  const rows = Math.ceil(count / cols);
  const gapX = useTwoCols ? (isPoster ? 4.0 : isTent ? 2.8 : 2.0) : 0;
  const gapY = isPoster ? 4.0 : isTent ? 2.8 : 1.9;

  const boxW = (w - gapX * (cols - 1)) / cols;
  const rawRowH = (h - gapY * (rows - 1)) / rows;

  // Tope de altura por tarjeta para jamás crear bloques vacíos gigantes
  const isSpacious = count <= 2 && !useTwoCols;
  const maxBoxH = isPoster
    ? isSpacious
      ? 68
      : 54
    : isTent
      ? isSpacious
        ? 50
        : 39
      : isSpacious
        ? 36
        : 27;

  const boxH = Math.max(15, Math.min(rawRowH, maxBoxH));
  const totalBlockH = rows * boxH + (rows - 1) * gapY;
  const startY = centerVertically && totalBlockH < h ? y + (h - totalBlockH) / 2 : y;

  // Factor de escala tipográfica según el espacio real de cada tarjeta
  const scale = isPoster
    ? isSpacious
      ? 1.15
      : 1.0
    : isTent
      ? isSpacious
        ? 0.9
        : 0.8
      : isSpacious
        ? 0.66
        : 0.58;

  visible.forEach((promo, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const bx = x + col * (boxW + gapX);
    const by = startY + row * (boxH + gapY);

    const accentRgb = getPromoAccentRgb(promo.type, isLya);
    const softTintRgb = getPromoSoftTintRgb(promo.type, isLya);
    const borderTintRgb = getPromoBorderTintRgb(promo.type, isLya);

    // Contenedor principal de la promo
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...(isLya ? borderTintRgb : [210, 215, 222]));
    doc.setLineWidth(0.32);
    doc.roundedRect(bx, by, boxW, boxH, 2.4, 2.4, 'FD');

    // Franja lateral de color para distinguir cada promo al instante
    const stripeW = isPoster ? 2.2 : isTent ? 1.7 : 1.2;
    doc.setFillColor(...accentRgb);
    doc.roundedRect(bx, by, stripeW, boxH, 1.1, 1.1, 'F');

    const padX = (isPoster ? 4.0 : isTent ? 2.8 : 1.9);
    const padY = (isPoster ? 3.4 : isTent ? 2.4 : 1.6);
    const contentX = bx + stripeW + padX;
    const contentW = boxW - stripeW - padX * 2;

    // 1. FILA SUPERIOR: Pill de oferta + Nombre + Pill de días (a la derecha si cabe)
    const shortLabel = pdfSafeText(getPromoShortLabel(promo));
    const pillFont = Math.max(4.8, 8.6 * scale);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(pillFont);
    const pillH = Math.max(3.4, 5.8 * scale);
    const pillW = Math.min(contentW * 0.42, doc.getTextWidth(shortLabel) + 5.2 * scale);

    doc.setFillColor(...accentRgb);
    doc.roundedRect(contentX, by + padY, pillW, pillH, pillH / 2, pillH / 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(shortLabel, contentX + pillW / 2, by + padY + pillH * 0.7, { align: 'center' });

    // Badge de días en la esquina superior derecha cuando es 1 columna y hay espacio
    let daysBadgeW = 0;
    const daysText = showDays ? pdfSafeText(formatPromoDaysShort(promo)) : '';
    const daysInHeader = showDays && !useTwoCols && boxW >= 90;
    if (daysInHeader && daysText) {
      const dFont = Math.max(4.6, 7.2 * scale);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(dFont);
      daysBadgeW = Math.min(contentW * 0.34, doc.getTextWidth(daysText) + 4.4 * scale);
      const dH = pillH * 0.88;
      const dx = contentX + contentW - daysBadgeW;
      const dy = by + padY + (pillH - dH) / 2;

      doc.setFillColor(...(isLya ? [243, 235, 224] : [243, 244, 246]));
      doc.setDrawColor(...(isLya ? [226, 206, 182] : [215, 220, 226]));
      doc.setLineWidth(0.2);
      doc.roundedRect(dx, dy, daysBadgeW, dH, dH / 2, dH / 2, 'FD');

      doc.setTextColor(...(isLya ? [120, 53, 15] : [75, 85, 99]));
      const dTrim = doc.splitTextToSize(daysText, daysBadgeW - 2.4)[0] || daysText;
      doc.text(dTrim, dx + daysBadgeW / 2, dy + dH * 0.7, { align: 'center' });
    }

    const nameX = contentX + pillW + 2.2 * scale;
    const nameMaxW = Math.max(12, contentW - pillW - daysBadgeW - (daysBadgeW > 0 ? 4.4 : 2.2) * scale);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(5.4, 10.2 * scale));
    if (isLya) doc.setTextColor(62, 39, 35);
    else doc.setTextColor(17, 24, 39);
    const nameLine = doc.splitTextToSize(pdfSafeText(promo.name || 'Promoción'), nameMaxW)[0] || '';
    doc.text(nameLine, nameX, by + padY + pillH * 0.72);

    // 2. DESCRIPCIÓN DE LA REGLA
    let curY = by + padY + pillH + 2.2 * scale;
    const bottomLimit = by + boxH - padY;
    const daysFooterH = showDays && !daysInHeader ? Math.max(3.0, 4.4 * scale) : 0;
    const prodNames = showProducts ? getPromoProductNames(promo, products) : [];
    const rewardNames = showProducts && promo.type === 'BOGO' ? getPromoRewardNames(promo, products) : [];
    const hasProdBlock =
      showProducts &&
      (promo.type === 'TICKET_DISCOUNT' || prodNames.length > 0 || rewardNames.length > 0);

    const ruleMaxH = hasProdBlock
      ? Math.max(4.5, (bottomLimit - daysFooterH - curY) * 0.36)
      : Math.max(5, bottomLimit - daysFooterH - curY);

    const ruleEndY = drawFittedLines(doc, getPromoRuleText(promo), contentX, curY, contentW, ruleMaxH, {
      startSize: Math.max(5.0, 8.8 * scale),
      minSize: 4.3,
      fontStyle: 'normal',
      colorRgb: isLya ? [93, 64, 55] : [55, 65, 81],
    });

    curY = ruleEndY + 1.4 * scale;

    // 3. BLOQUE VISUAL DESTACADO DE PRODUCTOS PARTICIPANTES (CON CHIPS)
    if (hasProdBlock && bottomLimit - daysFooterH - curY >= (isPoster ? 9 : 6.5)) {
      const stripAvailH = bottomLimit - daysFooterH - curY - (daysFooterH > 0 ? 1.2 : 0);
      const stripPadX = Math.max(1.5, 2.4 * scale);
      const stripPadY = Math.max(1.2, 1.8 * scale);
      const lblFont = Math.max(4.2, 6.4 * scale);
      const lblH = Math.max(2.6, 3.6 * scale);
      const chipFont = Math.max(4.4, 7.6 * scale);
      const chipH = Math.max(3.2, 5.2 * scale);

      const chipList =
        promo.type === 'TICKET_DISCOUNT'
          ? ['Todos los productos del menú']
          : prodNames;

      const chipAreaW = contentW - stripPadX * 2;
      const dryPrimary = drawProductChips(doc, chipList, {
        x: contentX + stripPadX,
        y: curY + stripPadY + lblH,
        maxW: chipAreaW,
        maxH: Math.max(chipH, stripAvailH - stripPadY * 2 - lblH),
        fontSize: chipFont,
        chipH,
        gapX: Math.max(1.1, 1.8 * scale),
        gapY: Math.max(1.0, 1.5 * scale),
        padX: Math.max(1.5, 2.4 * scale),
        dotRgb: accentRgb,
        dryRun: true,
      });

      let rewardNeededH = 0;
      if (rewardNames.length > 0 && stripAvailH - (stripPadY * 2 + lblH + dryPrimary.height) >= lblH + chipH + 1.5) {
        rewardNeededH = lblH + chipH + 1.6;
      }

      const naturalStripH = stripPadY * 2 + lblH + dryPrimary.height + rewardNeededH + 0.6;
      const stripH = Math.min(stripAvailH, Math.max(lblH + chipH + stripPadY * 2, naturalStripH));

      // Caja contenedora con fondo suave y borde del color de la promo
      doc.setFillColor(...softTintRgb);
      doc.setDrawColor(...borderTintRgb);
      doc.setLineWidth(0.22);
      doc.roundedRect(contentX, curY, contentW, stripH, 1.8, 1.8, 'FD');

      // Etiqueta PRODUCTOS PARTICIPANTES
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(lblFont);
      doc.setTextColor(...accentRgb);
      doc.text(
        promo.type === 'TICKET_DISCOUNT' ? 'APLICA EN:' : 'PRODUCTOS PARTICIPANTES:',
        contentX + stripPadX,
        curY + stripPadY + lblH * 0.68
      );

      // Chips de productos participantes
      const drawnPrimary = drawProductChips(doc, chipList, {
        x: contentX + stripPadX,
        y: curY + stripPadY + lblH + 0.4,
        maxW: chipAreaW,
        maxH: Math.max(chipH, stripH - stripPadY * 2 - lblH - rewardNeededH),
        fontSize: chipFont,
        chipH,
        gapX: Math.max(1.1, 1.8 * scale),
        gapY: Math.max(1.0, 1.5 * scale),
        padX: Math.max(1.5, 2.4 * scale),
        fillRgb: [255, 255, 255],
        borderRgb: borderTintRgb,
        textRgb: isLya ? [62, 39, 35] : [17, 24, 39],
        dotRgb: accentRgb,
      });

      // Fila extra de premios si es BOGO
      if (rewardNeededH > 0) {
        const rY = curY + stripPadY + lblH + drawnPrimary.height + 1.6;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(lblFont);
        doc.setTextColor(...(isLya ? [4, 120, 87] : [31, 41, 55]));
        doc.text('PREMIOS A ELEGIR:', contentX + stripPadX, rY + lblH * 0.65);

        drawProductChips(doc, rewardNames, {
          x: contentX + stripPadX,
          y: rY + lblH + 0.3,
          maxW: chipAreaW,
          maxH: chipH + 0.5,
          fontSize: chipFont,
          chipH,
          gapX: Math.max(1.1, 1.8 * scale),
          gapY: Math.max(1.0, 1.4 * scale),
          padX: Math.max(1.5, 2.4 * scale),
          fillRgb: isLya ? [236, 253, 245] : [255, 255, 255],
          borderRgb: isLya ? [167, 243, 208] : [209, 213, 219],
          textRgb: isLya ? [6, 95, 70] : [17, 24, 39],
          dotRgb: isLya ? [5, 150, 105] : [31, 41, 55],
        });
      }
    }

    // 4. PIE DE DÍAS (cuando va en 2 columnas o tarjetón chico)
    if (showDays && !daysInHeader && daysText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(4.4, 7.0 * scale));
      if (isLya) doc.setTextColor(120, 53, 15);
      else doc.setTextColor(107, 114, 128);
      doc.text(pdfSafeText(`Válido: ${daysText}`), contentX, bottomLimit - 0.3);
    }
  });

  return totalBlockH;
};

// ==========================================
// 🧩 MODO 3: COMBO (PROMOCIONES ACTIVAS + REGLAS CLAVE)
// ==========================================
const drawComboCard = (
  doc,
  promos,
  products,
  { innerX, bodyTop, innerW, bodyBottom, presetKey, isLya, showProducts, showDays }
) => {
  const isPoster = presetKey === 'poster';
  const isTent = presetKey === 'tent';
  const totalH = Math.max(40, bodyBottom - bodyTop);

  const titleH = isPoster ? 5.6 : isTent ? 4.4 : 3.2;
  const splitGap = isPoster ? 4.5 : isTent ? 3.2 : 2.2;

  // Proporción inteligente: si hay 1-2 promos, no les regalamos espacio vacío; se lo damos a las reglas
  const maxPromosRatio = promos.length <= 1 ? 0.38 : promos.length === 2 ? 0.52 : 0.57;
  const promosSectionMaxH = totalH * maxPromosRatio;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 10.0 : isTent ? 7.8 : 5.6);
  if (isLya) doc.setTextColor(120, 53, 15);
  else doc.setTextColor(17, 24, 39);
  doc.text(`PROMOCIONES ACTIVAS (${promos.length})`, innerX, bodyTop + titleH * 0.65);

  const usedPromosH = drawPromosListBlock(doc, promos, products, {
    x: innerX,
    y: bodyTop + titleH,
    w: innerW,
    h: Math.max(16, promosSectionMaxH - titleH),
    presetKey,
    isLya,
    showProducts,
    showDays,
    maxItems: isPoster ? 6 : isTent ? 4 : 4,
    centerVertically: false,
  });

  // Bloque inferior: Reglas Clave (arranca justo después de las promos reales, sin hueco)
  const rulesY = bodyTop + titleH + Math.max(16, usedPromosH) + splitGap;
  const rulesH = Math.max(20, bodyBottom - rulesY);

  if (isLya) {
    doc.setFillColor(253, 248, 238);
    doc.setDrawColor(222, 198, 167);
  } else {
    doc.setFillColor(249, 250, 251);
    doc.setDrawColor(215, 220, 226);
  }
  doc.setLineWidth(0.3);
  doc.roundedRect(innerX, rulesY, innerW, rulesH, 2.4, 2.4, 'FD');

  const pad = isPoster ? 3.8 : isTent ? 2.6 : 1.7;
  const headerH = isPoster ? 6.0 : isTent ? 4.5 : 3.2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 9.8 : isTent ? 7.5 : 5.3);
  if (isLya) doc.setTextColor(120, 53, 15);
  else doc.setTextColor(17, 24, 39);
  doc.text('REGLAS IMPORTANTES POR CUENTA', innerX + pad, rulesY + pad + headerH * 0.55);

  const summaryRules = [
    {
      num: '1',
      rgb: [225, 29, 72],
      title: 'Mismo color = Combinables',
      text: 'Puedes combinar productos con etiqueta del mismo color dentro de tu misma cuenta para completar la promoción.',
    },
    {
      num: '2',
      rgb: [124, 58, 237],
      title: 'Misma cuenta sin pagar',
      text: 'Las promos aplican dentro de tu misma cuenta mientras siga sin pagar, incluso si pides en varias rondas.',
    },
    {
      num: '3',
      rgb: [180, 83, 9],
      title: 'Unión de cuentas',
      text: 'Unir cuentas separadas NO activa 2x1, 3x2, Combos ni Regalos; únicamente aplica el Descuento por Ticket.',
    },
    {
      num: '4',
      rgb: [190, 18, 60],
      title: 'Cambios y cancelaciones',
      text: 'Mover productos a otra cuenta, cancelar artículos base o falta de inventario anula el beneficio.',
    },
  ];

  const colGap = isPoster ? 3.6 : isTent ? 2.5 : 1.6;
  const rowGap = isPoster ? 3.0 : isTent ? 2.0 : 1.3;
  const gridY = rulesY + pad + headerH;
  const gridW = innerW - pad * 2;
  const gridH = rulesH - pad * 2 - headerH;
  const cW = (gridW - colGap) / 2;
  const cH = (gridH - rowGap) / 2;

  summaryRules.forEach((r, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = innerX + pad + col * (cW + colGap);
    const cy = gridY + row * (cH + rowGap);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(isLya ? 230 : 220, isLya ? 212 : 224, isLya ? 188 : 230);
    doc.setLineWidth(0.22);
    doc.roundedRect(cx, cy, cW, cH, 1.8, 1.8, 'FD');

    const cPad = isPoster ? 3.0 : isTent ? 2.0 : 1.3;
    const bSize = isPoster ? 5.2 : isTent ? 4.0 : 2.8;

    doc.setFillColor(...(isLya ? r.rgb : [31, 41, 55]));
    doc.roundedRect(cx + cPad, cy + cPad, bSize, bSize, 0.9, 0.9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 7.6 : isTent ? 6.0 : 4.4);
    doc.setTextColor(255, 255, 255);
    doc.text(r.num, cx + cPad + bSize / 2, cy + cPad + bSize * 0.72, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 8.8 : isTent ? 6.8 : 4.9);
    if (isLya) doc.setTextColor(62, 39, 35);
    else doc.setTextColor(17, 24, 39);
    const rtLine = doc.splitTextToSize(pdfSafeText(r.title), cW - cPad * 2 - bSize - 1.5)[0] || '';
    doc.text(rtLine, cx + cPad + bSize + 1.6, cy + cPad + bSize * 0.72);

    const tY = cy + cPad + bSize + (isPoster ? 1.6 : 1.0);
    drawFittedLines(doc, r.text, cx + cPad, tY, cW - cPad * 2, cy + cH - cPad - tY, {
      startSize: isPoster ? 8.4 : isTent ? 6.5 : 4.6,
      minSize: 4.0,
      fontStyle: 'normal',
      colorRgb: isLya ? [93, 64, 55] : [55, 65, 81],
    });
  });
};

// ==========================================
// 🎯 MODO 4: TARJETA DEDICADA A UNA SOLA PROMOCIÓN
// (También usada automáticamente si "Solo Promos Activas" tiene 1 promo)
// ==========================================
const drawSinglePromoCard = (
  doc,
  promo,
  products,
  { innerX, bodyTop, innerW, bodyBottom, presetKey, isLya, showProducts, showDays }
) => {
  const isPoster = presetKey === 'poster';
  const isTent = presetKey === 'tent';
  const accentRgb = getPromoAccentRgb(promo.type, isLya);
  const softTintRgb = getPromoSoftTintRgb(promo.type, isLya);
  const borderTintRgb = getPromoBorderTintRgb(promo.type, isLya);

  const availTotalH = Math.max(40, bodyBottom - bodyTop);
  const gap = isPoster ? 6.5 : isTent ? 4.4 : 2.8;

  // Alturas bien proporcionadas para cada bloque
  const heroH = isPoster ? 46 : isTent ? 33 : 22;
  const ruleBoxH = isPoster ? 32 : isTent ? 24 : 16;
  const daysStripH = showDays ? (isPoster ? 18 : isTent ? 13.5 : 9.5) : 0;
  const policyStripH = isPoster ? 18 : isTent ? 14 : 10;

  const prodNames = getPromoProductNames(promo, products);
  const rewardNames = getPromoRewardNames(promo, products);
  const primaryChips =
    promo.type === 'TICKET_DISCOUNT'
      ? ['Todos los productos del menú']
      : prodNames.length > 0
        ? prodNames
        : ['Consulta productos participantes en barra'];

  // Calculamos altura real necesaria del bloque de productos (con chips grandes y legibles)
  const pPad = isPoster ? 5.0 : isTent ? 3.5 : 2.2;
  const pHeadH = isPoster ? 6.8 : isTent ? 5.2 : 3.6;
  const chipFont = isPoster ? 10.5 : isTent ? 8.2 : 5.6;
  const chipH = isPoster ? 8.2 : isTent ? 6.2 : 4.2;
  const chipGapX = isPoster ? 2.8 : isTent ? 2.0 : 1.3;
  const chipGapY = isPoster ? 2.6 : isTent ? 1.8 : 1.2;

  const fixedOtherH =
    heroH +
    ruleBoxH +
    daysStripH +
    policyStripH +
    gap * (2 + (showProducts ? 1 : 0) + (showDays ? 1 : 0));

  const maxProdBoxH = Math.max(18, availTotalH - fixedOtherH);

  let prodBoxH = 0;
  let rewardSubH = 0;
  if (showProducts) {
    const dryMain = drawProductChips(doc, primaryChips, {
      x: innerX + pPad,
      y: 0,
      maxW: innerW - pPad * 2,
      maxH: Math.max(chipH, maxProdBoxH - pPad * 2 - pHeadH),
      fontSize: chipFont,
      chipH,
      gapX: chipGapX,
      gapY: chipGapY,
      padX: isPoster ? 3.6 : isTent ? 2.6 : 1.8,
      dotRgb: accentRgb,
      dryRun: true,
    });

    if (rewardNames.length > 0) {
      const dryRew = drawProductChips(doc, rewardNames, {
        x: innerX + pPad,
        y: 0,
        maxW: innerW - pPad * 2,
        maxH: chipH * 2 + chipGapY,
        fontSize: chipFont,
        chipH,
        gapX: chipGapX,
        gapY: chipGapY,
        padX: isPoster ? 3.6 : isTent ? 2.6 : 1.8,
        dotRgb: [5, 150, 105],
        dryRun: true,
      });
      rewardSubH = pHeadH + dryRew.height + (isPoster ? 4.0 : 2.5);
    }

    const naturalProdH = pPad * 2 + pHeadH + dryMain.height + rewardSubH + (isPoster ? 3.0 : 1.8);
    prodBoxH = Math.min(maxProdBoxH, Math.max(isPoster ? 28 : 20, naturalProdH));
  }

  // Centramos verticalmente toda la composición para que jamás quede hueco feo abajo
  const usedTotalH = fixedOtherH + prodBoxH;
  let curY = usedTotalH < availTotalH ? bodyTop + (availTotalH - usedTotalH) / 2 : bodyTop;

  // 1. HERO BANNER
  doc.setFillColor(...accentRgb);
  doc.roundedRect(innerX, curY, innerW, heroH, 3.2, 3.2, 'F');

  const shortBadge = pdfSafeText(getPromoShortLabel(promo));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPoster ? 30 : isTent ? 21 : 14);
  doc.setTextColor(255, 255, 255);
  doc.text(shortBadge, innerX + innerW / 2, curY + heroH * 0.5, { align: 'center' });

  drawFittedLines(
    doc,
    promo.name || getPromoTypeLabel(promo.type),
    innerX + 4,
    curY + heroH * 0.58,
    innerW - 8,
    heroH * 0.36,
    {
      startSize: isPoster ? 13.5 : isTent ? 9.8 : 6.8,
      minSize: 5.0,
      fontStyle: 'bold',
      colorRgb: [255, 255, 255],
      align: 'center',
    }
  );

  curY += heroH + gap;

  // 2. REGLA EXPLICADA
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...(isLya ? borderTintRgb : [215, 220, 226]));
  doc.setLineWidth(0.32);
  doc.roundedRect(innerX, curY, innerW, ruleBoxH, 2.6, 2.6, 'FD');

  drawFittedLines(
    doc,
    getPromoRuleText(promo),
    innerX + 5,
    curY + (isPoster ? 5.0 : 3.0),
    innerW - 10,
    ruleBoxH - (isPoster ? 9 : 5.5),
    {
      startSize: isPoster ? 13.5 : isTent ? 10.0 : 6.8,
      minSize: 5.2,
      fontStyle: 'bold',
      colorRgb: isLya ? [62, 39, 35] : [17, 24, 39],
      align: 'center',
    }
  );

  curY += ruleBoxH + gap;

  // 3. PRODUCTOS PARTICIPANTES EN CHIPS DESTACADOS
  if (showProducts && prodBoxH > 0) {
    doc.setFillColor(...softTintRgb);
    doc.setDrawColor(...borderTintRgb);
    doc.setLineWidth(0.32);
    doc.roundedRect(innerX, curY, innerW, prodBoxH, 2.6, 2.6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 9.6 : isTent ? 7.4 : 5.3);
    doc.setTextColor(...accentRgb);
    doc.text(
      promo.type === 'TICKET_DISCOUNT'
        ? 'APLICA EN TODOS ESTOS PRODUCTOS'
        : 'PRODUCTOS PARTICIPANTES (COMBINABLES EN TU CUENTA)',
      innerX + innerW / 2,
      curY + pPad + pHeadH * 0.55,
      { align: 'center' }
    );

    const chipsStartY = curY + pPad + pHeadH + (isPoster ? 1.5 : 0.8);
    const drawnMain = drawProductChips(doc, primaryChips, {
      x: innerX + pPad,
      y: chipsStartY,
      maxW: innerW - pPad * 2,
      maxH: Math.max(chipH, prodBoxH - pPad * 2 - pHeadH - rewardSubH),
      fontSize: chipFont,
      chipH,
      gapX: chipGapX,
      gapY: chipGapY,
      padX: isPoster ? 3.6 : isTent ? 2.6 : 1.8,
      fillRgb: [255, 255, 255],
      borderRgb: borderTintRgb,
      textRgb: isLya ? [62, 39, 35] : [17, 24, 39],
      dotRgb: accentRgb,
      centerRows: true,
    });

    if (rewardNames.length > 0 && rewardSubH > 0) {
      const rY = chipsStartY + drawnMain.height + (isPoster ? 4.0 : 2.4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isPoster ? 9.2 : isTent ? 7.0 : 5.0);
      doc.setTextColor(...(isLya ? [4, 120, 87] : [31, 41, 55]));
      doc.text('PREMIOS A ELEGIR', innerX + innerW / 2, rY + pHeadH * 0.55, { align: 'center' });

      drawProductChips(doc, rewardNames, {
        x: innerX + pPad,
        y: rY + pHeadH + 0.8,
        maxW: innerW - pPad * 2,
        maxH: Math.max(chipH, curY + prodBoxH - pPad - (rY + pHeadH + 0.8)),
        fontSize: chipFont,
        chipH,
        gapX: chipGapX,
        gapY: chipGapY,
        padX: isPoster ? 3.6 : isTent ? 2.6 : 1.8,
        fillRgb: isLya ? [236, 253, 245] : [255, 255, 255],
        borderRgb: isLya ? [167, 243, 208] : [209, 213, 219],
        textRgb: isLya ? [6, 95, 70] : [17, 24, 39],
        dotRgb: isLya ? [5, 150, 105] : [31, 41, 55],
        centerRows: true,
      });
    }

    curY += prodBoxH + gap;
  }

  // 4. DÍAS VÁLIDOS (PASTILLAS LUN–DOM)
  if (showDays) {
    const activeDays = parsePromoDays(promo);
    const allDays = [
      { id: 1, label: 'LUN' },
      { id: 2, label: 'MAR' },
      { id: 3, label: 'MIÉ' },
      { id: 4, label: 'JUE' },
      { id: 5, label: 'VIE' },
      { id: 6, label: 'SÁB' },
      { id: 0, label: 'DOM' },
    ];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPoster ? 8.5 : isTent ? 6.6 : 4.8);
    if (isLya) doc.setTextColor(120, 53, 15);
    else doc.setTextColor(75, 85, 99);
    doc.text(pdfSafeText('DÍAS VÁLIDOS:'), innerX, curY + (isPoster ? 3.5 : 2.6));

    const pillY = curY + (isPoster ? 5.5 : isTent ? 4.2 : 3.2);
    const pillH = Math.max(4.5, daysStripH - (isPoster ? 6.0 : 4.6));
    const pillGap = isPoster ? 2.4 : isTent ? 1.6 : 1.1;
    const pillW = (innerW - pillGap * 6) / 7;

    allDays.forEach((d, i) => {
      const isOn = activeDays.length === 0 || activeDays.includes(d.id);
      const px = innerX + i * (pillW + pillGap);

      if (isOn) {
        doc.setFillColor(...accentRgb);
        doc.roundedRect(px, pillY, pillW, pillH, 1.5, 1.5, 'F');
        doc.setTextColor(255, 255, 255);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(210, 215, 222);
        doc.setLineWidth(0.22);
        doc.roundedRect(px, pillY, pillW, pillH, 1.5, 1.5, 'FD');
        doc.setTextColor(175, 180, 190);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isPoster ? 8.2 : isTent ? 6.4 : 4.6);
      doc.text(pdfSafeText(d.label), px + pillW / 2, pillY + pillH * 0.68, { align: 'center' });
    });

    curY += daysStripH + gap;
  }

  // 5. CONDICIONES BREVES POR CUENTA
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(isLya ? 222 : 215, isLya ? 198 : 220, isLya ? 167 : 226);
  doc.setLineWidth(0.25);
  doc.roundedRect(innerX, curY, innerW, policyStripH, 2.0, 2.0, 'FD');

  const policyText =
    promo.type === 'TICKET_DISCOUNT'
      ? 'Aplica automáticamente sobre el total de tu misma cuenta sin pagar (incluyendo varias rondas o cuentas unidas). Sujeto a vigencia.'
      : 'Válido dentro de tu misma cuenta mientras siga sin pagar, incluso si pides en varias rondas. No acumulable entre cuentas separadas ni al unir cuentas. Sujeto a disponibilidad.';

  drawFittedLines(doc, policyText, innerX + 3, curY + 1.8, innerW - 6, policyStripH - 3.0, {
    startSize: isPoster ? 8.2 : isTent ? 6.3 : 4.6,
    minSize: 4.0,
    fontStyle: 'normal',
    colorRgb: isLya ? [93, 64, 55] : [75, 85, 99],
    align: 'center',
  });
};

// ==========================================
// 📄 GENERADOR DE PDF MULTIPÁGINA (HOJA CARTA)
// ==========================================
export const downloadPromotionsLabelsPdf = async (
  items = [],
  {
    products = [],
    presetKey = 'tent',
    labelTheme = 'lya',
    showProducts = true,
    showDays = true,
    showFooterNote = true,
    showCutGuides = true,
    filePrefix = 'Promociones-y-Reglas-Lya',
  } = {}
) => {
  const preset = PROMO_LABEL_PRESETS[presetKey] || PROMO_LABEL_PRESETS.tent;
  const isLya = labelTheme === 'lya';

  const expanded = [];
  for (const entry of items) {
    const item = entry?.item || entry;
    const qty = Math.max(1, parseInt(entry?.qty ?? 1, 10) || 1);
    if (!item?.id) continue;
    for (let i = 0; i < qty; i++) {
      expanded.push(item);
    }
  }

  if (expanded.length === 0) {
    throw new Error('No hay tarjetas seleccionadas para generar.');
  }

  const logoBorderHex = isLya ? '#78350F' : '#111827';
  const circularLogo = await buildCircularLogoDataUrl(logoLya, logoBorderHex);

  const doc = new jsPDF({
    orientation: preset.orientation,
    unit: 'mm',
    format: 'letter',
  });

  const cellW = (preset.pageW - preset.marginX * 2 - preset.gapX * (preset.cols - 1)) / preset.cols;
  const cellH = (preset.pageH - preset.marginY * 2 - preset.gapY * (preset.rows - 1)) / preset.rows;
  const perPage = preset.cols * preset.rows;
  const totalPages = Math.ceil(expanded.length / perPage);

  const footerText =
    '¿Prefieres ordenar sin usar el celular? Solicita tu pedido a nuestro personal indicando tus productos y en qué cuenta van.';

  expanded.forEach((item, globalIndex) => {
    if (globalIndex > 0 && globalIndex % perPage === 0) {
      doc.addPage('letter', preset.orientation);
    }

    const indexOnPage = globalIndex % perPage;
    const col = indexOnPage % preset.cols;
    const row = Math.floor(indexOnPage / preset.cols);

    const x = preset.marginX + col * (cellW + preset.gapX);
    const y = preset.marginY + row * (cellH + preset.gapY);

    // 1. Fondo y guías de recorte
    if (isLya) {
      doc.setFillColor(250, 246, 240);
      doc.setDrawColor(222, 198, 167);
      doc.setLineWidth(0.4);
      doc.setLineDashPattern(showCutGuides && perPage > 1 ? [1.5, 1.2] : [], 0);
      doc.roundedRect(x, y, cellW, cellH, 3.0, 3.0, 'FD');
    } else {
      doc.setFillColor(255, 255, 255);
      if (showCutGuides && perPage > 1) {
        doc.setDrawColor(175, 180, 190);
        doc.setLineWidth(0.3);
        doc.setLineDashPattern([1.5, 1.2], 0);
        doc.roundedRect(x, y, cellW, cellH, 2.8, 2.8, 'FD');
      } else {
        doc.setDrawColor(220, 224, 230);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, y, cellW, cellH, 2.8, 2.8, 'FD');
      }
    }
    doc.setLineDashPattern([], 0);

    // Línea de corte central en modo 2/hoja (Mesas)
    if (presetKey === 'tent' && showCutGuides && indexOnPage === 0) {
      doc.setDrawColor(160, 165, 175);
      doc.setLineWidth(0.3);
      doc.setLineDashPattern([2.2, 2.0], 0);
      doc.line(preset.pageW / 2, 4, preset.pageW / 2, preset.pageH - 4);
      doc.setLineDashPattern([], 0);
    }

    const padX = presetKey === 'poster' ? 7.5 : presetKey === 'tent' ? 5.2 : 3.2;
    const padY = presetKey === 'poster' ? 7.0 : presetKey === 'tent' ? 5.0 : 3.0;
    const innerX = x + padX;
    const innerW = cellW - padX * 2;

    // Si "Solo Promos Activas" tiene exactamente 1 promo, usa el diseño destacado sin espacio vacío
    const effectiveSinglePromo =
      item.mode === 'single_promo'
        ? item.promo
        : item.mode === 'promos_only' && (item.promos || []).length === 1
          ? item.promos[0]
          : null;

    const headerMap = {
      rules_only: {
        subtitle: 'Funciones de Promociones y Reglas por Cuenta',
        badge: 'GUÍA EN MESA',
      },
      promos_only: {
        subtitle: 'Promociones Activas en Barra y Mesa',
        badge: 'PROMOCIONES',
      },
      combo: {
        subtitle: 'Promociones Activas y Reglas por Cuenta',
        badge: 'PROMOS + REGLAS',
      },
      single_promo: {
        subtitle: getPromoTypeLabel(effectiveSinglePromo?.type),
        badge: 'PROMOCIÓN',
      },
    };

    const hMeta = effectiveSinglePromo
      ? headerMap.single_promo
      : headerMap[item.mode] || headerMap.rules_only;

    const bodyTop = drawCardHeader(doc, {
      x: innerX,
      y: y + padY,
      w: innerW,
      presetKey,
      isLya,
      circularLogo,
      title: 'Lya Pastelería & Cafetería',
      subtitle: hMeta.subtitle,
      badgeText: hMeta.badge,
    });

    const footerH = showFooterNote
      ? presetKey === 'poster'
        ? 11.5
        : presetKey === 'tent'
          ? 9.0
          : 6.5
      : 0;
    const footerGap = showFooterNote ? (presetKey === 'poster' ? 3.5 : 2.2) : 0;
    const bodyBottom = y + cellH - padY - footerH - footerGap;

    if (item.mode === 'rules_only') {
      drawRulesOnlyCard(doc, { innerX, bodyTop, innerW, bodyBottom, presetKey, isLya });
    } else if (effectiveSinglePromo) {
      drawSinglePromoCard(doc, effectiveSinglePromo, products, {
        innerX,
        bodyTop,
        innerW,
        bodyBottom,
        presetKey,
        isLya,
        showProducts,
        showDays,
      });
    } else if (item.mode === 'promos_only') {
      drawPromosListBlock(doc, item.promos || [], products, {
        x: innerX,
        y: bodyTop,
        w: innerW,
        h: Math.max(20, bodyBottom - bodyTop),
        presetKey,
        isLya,
        showProducts,
        showDays,
        maxItems: presetKey === 'poster' ? 10 : presetKey === 'tent' ? 8 : 6,
        centerVertically: true,
      });
    } else if (item.mode === 'combo') {
      drawComboCard(doc, item.promos || [], products, {
        innerX,
        bodyTop,
        innerW,
        bodyBottom,
        presetKey,
        isLya,
        showProducts,
        showDays,
      });
    }

    if (showFooterNote) {
      drawCardFooterNote(doc, {
        x: innerX,
        y: y + cellH - padY - footerH,
        w: innerW,
        h: footerH,
        presetKey,
        isLya,
        text: footerText,
      });
    }
  });

  const themeSlug = isLya ? 'ColorLya' : 'AhorroTinta';
  const presetSlug = presetKey === 'poster' ? 'Cartel' : presetKey === 'tent' ? 'Mesas-2xHoja' : 'Tarjeton-4xHoja';
  doc.save(`${filePrefix}-${presetSlug}-${expanded.length}tarjetas-${themeSlug}.pdf`);

  return {
    totalLabels: expanded.length,
    totalPages,
  };
};