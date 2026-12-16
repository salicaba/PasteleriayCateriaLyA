// frontend/src/modules/cafeteria/utils/qrLabelsPdf.js
import { jsPDF } from 'jspdf';
import logoLya from '../../../assets/logo.jpeg';

// ==========================================
// 🧩 CONFIGURACIÓN DE HOJA TAMAÑO CARTA (mm)
// ==========================================
export const LETTER_W = 215.9;
export const LETTER_H = 279.4;

export const QR_LABEL_PRESETS = {
  compact: {
    id: 'compact',
    label: 'Chica (9 / hoja)',
    shortLabel: '9 / hoja',
    usageHint: 'Pegatina',
    cols: 3,
    rows: 3,
    marginX: 8,
    marginY: 10,
    gapX: 5,
    gapY: 5,
  },
  medium: {
    id: 'medium',
    label: 'Mediana (4 / hoja)',
    shortLabel: '4 / hoja',
    usageHint: 'Tarjetón',
    cols: 2,
    rows: 2,
    marginX: 10,
    marginY: 12,
    gapX: 7,
    gapY: 7,
  },
  large: {
    id: 'large',
    label: 'Grande (2 / hoja)',
    shortLabel: '2 / hoja',
    usageHint: 'Parador',
    cols: 1,
    rows: 2,
    marginX: 12,
    marginY: 12,
    gapX: 0,
    gapY: 8,
  },
};

// ==========================================
// 🎨 HELPERS GRÁFICOS PARA PDF DE ALTA RESOLUCIÓN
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

const svgElementToPngDataUrl = (svgEl, pixelSize = 640) =>
  new Promise((resolve) => {
    if (!svgEl) return resolve(null);
    try {
      const cloned = svgEl.cloneNode(true);
      cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      cloned.setAttribute('width', String(pixelSize));
      cloned.setAttribute('height', String(pixelSize));

      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(cloned);
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = pixelSize;
        canvas.height = pixelSize;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, pixelSize, pixelSize);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, pixelSize, pixelSize);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });

// Sanitiza caracteres fuera de Latin-1 que jsPDF Helvetica no renderiza
const pdfSafeText = (text) =>
  String(text || '')
    .replace(/[•·]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();

// ==========================================
// 📄 GENERADOR DE PDF MULTIPÁGINA (HOJA CARTA)
// items: [{ item, qty }]
// svgRefsMap: { [item.id]: SVGElement }
// ==========================================
export const downloadQrLabelsPdf = async (
  items = [],
  svgRefsMap = {},
  {
    presetKey = 'medium',
    labelTheme = 'lya',
    showUrl = true,
    showCutGuides = true,
    filePrefix = 'Etiquetas-QR-Lya',
  } = {}
) => {
  const preset = QR_LABEL_PRESETS[presetKey] || QR_LABEL_PRESETS.medium;
  const isLya = labelTheme === 'lya';

  const expanded = [];
  const qrDataCache = {};

  for (const entry of items) {
    const item = entry?.item || entry;
    const qty = Math.max(1, parseInt(entry?.qty ?? 1, 10) || 1);
    if (!item?.id) continue;

    if (!qrDataCache[item.id]) {
      qrDataCache[item.id] = await svgElementToPngDataUrl(svgRefsMap[item.id], 680);
    }

    for (let i = 0; i < qty; i++) {
      expanded.push(item);
    }
  }

  if (expanded.length === 0) {
    throw new Error('No hay códigos QR seleccionados para generar.');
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

  expanded.forEach((item, globalIndex) => {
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
      doc.setLineWidth(0.4);
      doc.setLineDashPattern(showCutGuides ? [1.5, 1.2] : [], 0);
      doc.roundedRect(x, y, cellW, cellH, 3.2, 3.2, 'FD');
    } else {
      doc.setFillColor(255, 255, 255);
      if (showCutGuides) {
        doc.setDrawColor(175, 180, 190);
        doc.setLineWidth(0.3);
        doc.setLineDashPattern([1.5, 1.2], 0);
        doc.roundedRect(x, y, cellW, cellH, 2.8, 2.8, 'FD');
      }
    }
    doc.setLineDashPattern([], 0);

    const qrPng = qrDataCache[item.id];
    const titleSafe = pdfSafeText(item.title);
    const subtitleSafe = pdfSafeText(item.subtitle);
    const urlSafe = pdfSafeText(item.displayUrl);

    // ==========================================
    // LAYOUT GRANDE (2 / HOJA): HORIZONTAL TIPO PARADOR
    // ==========================================
    if (presetKey === 'large') {
      const padX = 7.0;
      const padY = 7.0;
      const qrFrameSize = Math.min(98, cellH - padY * 2);
      const qrFrameX = x + cellW - padX - qrFrameSize;
      const qrFrameY = y + (cellH - qrFrameSize) / 2;

      // Marco blanco del QR a la derecha
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(isLya ? 222 : 209, isLya ? 198 : 213, isLya ? 167 : 219);
      doc.setLineWidth(0.35);
      doc.roundedRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 3.2, 3.2, 'FD');

      if (qrPng) {
        const innerPad = 4.2;
        const drawSize = qrFrameSize - innerPad * 2;
        doc.addImage(qrPng, 'PNG', qrFrameX + innerPad, qrFrameY + innerPad, drawSize, drawSize);
      }

      // Columna izquierda: identidad + título + instrucción + URL
      const leftX = x + padX;
      const leftW = qrFrameX - leftX - 6.5;
      const leftCenterX = leftX + leftW / 2;

      let cursorY = y + padY + 4;

      if (circularLogo) {
        const logoMm = 21;
        doc.addImage(circularLogo, 'PNG', leftCenterX - logoMm / 2, cursorY, logoMm, logoMm);
        cursorY += logoMm + 5.5;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      if (isLya) doc.setTextColor(120, 53, 15);
      else doc.setTextColor(107, 114, 128);
      doc.text('Lya Pastelería & Cafetería', leftCenterX, cursorY, { align: 'center' });
      cursorY += 10.5;

      // Título principal grande
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      if (isLya) doc.setTextColor(62, 39, 35);
      else doc.setTextColor(17, 24, 39);
      const titleLines = doc.splitTextToSize(titleSafe, leftW);
      titleLines.slice(0, 2).forEach((line, idx) => {
        doc.text(line, leftCenterX, cursorY + idx * 8.5, { align: 'center' });
      });
      cursorY += Math.min(2, titleLines.length) * 8.5 + 4;

      // Cápsula de subtítulo / llamado a la acción
      const pillH = 9.0;
      if (isLya) doc.setFillColor(120, 53, 15);
      else doc.setFillColor(243, 244, 246);
      doc.roundedRect(leftX + 2, cursorY, leftW - 4, pillH, 2.4, 2.4, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      if (isLya) doc.setTextColor(255, 255, 255);
      else doc.setTextColor(17, 24, 39);
      doc.text(subtitleSafe, leftCenterX, cursorY + pillH * 0.66, { align: 'center' });

      // Enlace URL al pie de la columna izquierda
      if (showUrl && urlSafe) {
        const urlY = y + cellH - padY - 2;
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.5);
        if (isLya) doc.setTextColor(93, 64, 55);
        else doc.setTextColor(55, 65, 81);
        const urlLines = doc.splitTextToSize(urlSafe, leftW);
        doc.text(urlLines[0] || urlSafe, leftCenterX, urlY, { align: 'center' });
      }
      return;
    }

    // ==========================================
    // LAYOUT CHICA (9 / HOJA) Y MEDIANA (4 / HOJA): TARJETA VERTICAL
    // ==========================================
    const isMedium = presetKey === 'medium';
    const padX = isMedium ? 4.2 : 2.6;
    const padY = isMedium ? 4.0 : 2.5;
    const innerX = x + padX;
    const innerW = cellW - padX * 2;
    const centerX = x + cellW / 2;

    // 2. Cabecera: Logo circular + Marca + Título
    const logoMm = isMedium ? 11.5 : 7.6;
    if (circularLogo) {
      doc.addImage(circularLogo, 'PNG', innerX, y + padY, logoMm, logoMm);
    }

    const textStartX = innerX + logoMm + (isMedium ? 2.6 : 1.8);
    const textMaxW = Math.max(15, innerW - logoMm - (isMedium ? 3.0 : 2.0));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isMedium ? 7.4 : 5.4);
    if (isLya) doc.setTextColor(120, 53, 15);
    else doc.setTextColor(107, 114, 128);
    doc.text('Lya Pastelería & Cafetería', textStartX, y + padY + (isMedium ? 3.5 : 2.3));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isMedium ? 15.5 : 10.5);
    if (isLya) doc.setTextColor(62, 39, 35);
    else doc.setTextColor(17, 24, 39);
    const titleLines = doc.splitTextToSize(titleSafe, textMaxW);
    doc.text(titleLines[0] || titleSafe, textStartX, y + padY + (isMedium ? 10.2 : 6.7));

    let cursorY = y + padY + logoMm + (isMedium ? 2.5 : 1.6);

    // 3. Franja / cápsula de subtítulo
    const pillH = isMedium ? 6.0 : 4.2;
    if (isLya) doc.setFillColor(241, 230, 214);
    else doc.setFillColor(243, 244, 246);
    doc.roundedRect(innerX, cursorY, innerW, pillH, 1.5, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isMedium ? 8.3 : 5.9);
    if (isLya) doc.setTextColor(109, 59, 26);
    else doc.setTextColor(55, 65, 81);
    const subLines = doc.splitTextToSize(subtitleSafe, innerW - 3);
    doc.text(subLines[0] || subtitleSafe, centerX, cursorY + pillH * 0.7, { align: 'center' });

    cursorY += pillH + (isMedium ? 2.8 : 1.8);

    // 4. Caja blanca cuadrada para el código QR
    const urlAreaH = showUrl ? (isMedium ? 6.2 : 4.4) : 0.6;
    const availH = y + cellH - padY - urlAreaH - cursorY;
    const qrBoxSize = Math.max(20, Math.min(innerW, availH));
    const qrBoxX = centerX - qrBoxSize / 2;
    const qrBoxY = cursorY + Math.max(0, (availH - qrBoxSize) / 2);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(isLya ? 222 : 220, isLya ? 198 : 224, isLya ? 167 : 230);
    doc.setLineWidth(0.28);
    doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 2.0, 2.0, 'FD');

    if (qrPng) {
      const qrPad = isMedium ? 2.8 : 1.8;
      const drawSize = qrBoxSize - qrPad * 2;
      doc.addImage(qrPng, 'PNG', qrBoxX + qrPad, qrBoxY + qrPad, drawSize, drawSize);
    }

    // 5. Enlace URL debajo
    if (showUrl && urlSafe) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(isMedium ? 7.6 : 5.3);
      if (isLya) doc.setTextColor(93, 64, 55);
      else doc.setTextColor(31, 41, 55);
      const urlLines = doc.splitTextToSize(urlSafe, innerW);
      doc.text(urlLines[0] || urlSafe, centerX, y + cellH - padY - 0.8, { align: 'center' });
    }
  });

  const themeSlug = isLya ? 'ColorLya' : 'AhorroTinta';
  doc.save(`${filePrefix}-Carta-${expanded.length}qrs-${themeSlug}.pdf`);

  return {
    totalLabels: expanded.length,
    totalPages,
  };
};