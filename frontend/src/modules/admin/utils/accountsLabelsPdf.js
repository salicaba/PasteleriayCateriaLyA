// frontend/src/modules/admin/utils/accountsLabelsPdf.js
import { jsPDF } from 'jspdf';
import logoLya from '../../../assets/logo.jpeg';

// ==========================================
// 🧩 CONFIGURACIÓN DE HOJA TAMAÑO CARTA (mm)
// Homologada con Control QR (9, 4 y 2 por hoja)
// ==========================================
export const LETTER_W = 215.9;
export const LETTER_H = 279.4;

export const ACCOUNTS_LABEL_PRESETS = {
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

const svgElementToPngDataUrl = (svgEl, pixelSize = 680) =>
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

const pdfSafeText = (text) =>
  String(text || '')
    .replace(/[•·]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();

const formatPhoneNice = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return digits;
};

// ==========================================
// 🧩 DIBUJADOR DE BLOQUES DE CUENTAS BANCARIAS
// ==========================================
const drawAccountsList = (
  doc,
  accounts,
  { x, y, w, h, isLya, density = 'medium' }
) => {
  if (!Array.isArray(accounts) || accounts.length === 0) return;

  const maxVisible = density === 'compact' ? 3 : 4;
  const visible = accounts.slice(0, maxVisible);
  const count = visible.length;
  const gapY = density === 'compact' ? 1.4 : density === 'medium' ? 2.2 : 3.0;

  // En formato grande (parador) sin QR lateral, usamos 2 columnas cuando hay 2+ cuentas
  const useTwoCols = density === 'large_wide' && count >= 2;
  const cols = useTwoCols ? 2 : 1;
  const rows = Math.ceil(count / cols);
  const gapX = useTwoCols ? 3.5 : 0;

  const boxW = (w - gapX * (cols - 1)) / cols;
  const boxH = Math.max(10, (h - gapY * (rows - 1)) / rows);

  visible.forEach((acc, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const bx = x + col * (boxW + gapX);
    const by = y + row * (boxH + gapY);

    // Contenedor de cada cuenta
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(isLya ? 226 : 215, isLya ? 206 : 220, isLya ? 182 : 226);
    doc.setLineWidth(0.25);
    doc.roundedRect(bx, by, boxW, boxH, 1.8, 1.8, 'FD');

    const padX = density === 'compact' ? 1.8 : 2.8;
    const innerX = bx + padX;
    const innerW = boxW - padX * 2;

    const bankName = pdfSafeText(acc.bank_name || 'Banco');
    const holder = pdfSafeText(acc.account_holder || '');
    const accountNum = pdfSafeText(acc.account_number || '');
    const clabe = pdfSafeText(acc.clabe || '');

    // Armamos las líneas según el espacio real disponible en boxH
    const showHolder = Boolean(holder) && boxH >= 15.5;
    const dataRows = [];
    if (showHolder) dataRows.push({ label: 'Titular:', val: holder, mono: false });
    if (accountNum) dataRows.push({ label: 'Cuenta:', val: accountNum, mono: true });
    if (clabe) dataRows.push({ label: 'CLABE:', val: clabe, mono: true });

    const totalLines = 1 + dataRows.length;
    const maxLineH = (boxH - 2.2) / Math.max(1, totalLines);

    // Escalado automático de fuente para que nunca se encime ni se salga
    let bankFontSize =
      density === 'compact' ? 6.6 : density === 'medium' ? 8.8 : 10.2;
    let dataFontSize =
      density === 'compact' ? 5.6 : density === 'medium' ? 7.6 : 8.8;

    if (maxLineH < 3.4) {
      bankFontSize = Math.min(bankFontSize, 5.8);
      dataFontSize = Math.min(dataFontSize, 5.0);
    } else if (maxLineH < 4.5) {
      bankFontSize = Math.min(bankFontSize, 7.2);
      dataFontSize = Math.min(dataFontSize, 6.2);
    }

    const lineStep = Math.min(
      density === 'compact' ? 3.5 : density === 'medium' ? 4.8 : 5.6,
      maxLineH
    );
    const contentH = totalLines * lineStep;
    let cy = by + (boxH - contentH) / 2 + lineStep * 0.78;

    // Nombre del Banco
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(bankFontSize);
    if (isLya) doc.setTextColor(120, 53, 15);
    else doc.setTextColor(17, 24, 39);
    const bankLines = doc.splitTextToSize(bankName, innerW);
    doc.text(bankLines[0] || bankName, innerX, cy);
    cy += lineStep;

    // Datos (Titular / Cuenta / CLABE)
    dataRows.forEach((rowItem) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(dataFontSize);
      if (isLya) doc.setTextColor(135, 95, 70);
      else doc.setTextColor(107, 114, 128);
      doc.text(rowItem.label, innerX, cy);

      const labelW = doc.getTextWidth(`${rowItem.label} `) + 0.6;
      const valMaxW = Math.max(10, innerW - labelW);

      doc.setFont(rowItem.mono ? 'courier' : 'helvetica', 'bold');
      // Ajustar tamaño si el número monospace es muy largo para el ancho
      let valFont = dataFontSize;
      doc.setFontSize(valFont);
      while (valFont > 4.4 && doc.getTextWidth(rowItem.val) > valMaxW) {
        valFont -= 0.35;
        doc.setFontSize(valFont);
      }

      if (isLya) doc.setTextColor(52, 33, 28);
      else doc.setTextColor(17, 24, 39);

      const valLines = doc.splitTextToSize(rowItem.val, valMaxW);
      doc.text(valLines[0] || rowItem.val, innerX + labelW, cy);
      cy += lineStep;
    });
  });
};

// ==========================================
// 📄 GENERADOR DE PDF MULTIPÁGINA (HOJA CARTA)
// items: [{ item, qty }]
//   item.mode: 'qr_only' | 'accounts_only' | 'combo'
// ==========================================
export const downloadAccountsLabelsPdf = async (
  items = [],
  qrSvgElement = null,
  {
    presetKey = 'medium',
    labelTheme = 'lya',
    whatsappNumber = '',
    displayUrl = '',
    showWhatsapp = true,
    showUrl = true,
    showCutGuides = true,
    filePrefix = 'Cuentas-Transferencia-Lya',
  } = {}
) => {
  const preset = ACCOUNTS_LABEL_PRESETS[presetKey] || ACCOUNTS_LABEL_PRESETS.medium;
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

  const needsQr = expanded.some((it) => it.mode === 'qr_only' || it.mode === 'combo');
  const logoBorderHex = isLya ? '#78350F' : '#111827';

  const [circularLogo, qrPng] = await Promise.all([
    buildCircularLogoDataUrl(logoLya, logoBorderHex),
    needsQr ? svgElementToPngDataUrl(qrSvgElement, 680) : Promise.resolve(null),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const cellW = (LETTER_W - preset.marginX * 2 - preset.gapX * (preset.cols - 1)) / preset.cols;
  const cellH = (LETTER_H - preset.marginY * 2 - preset.gapY * (preset.rows - 1)) / preset.rows;
  const perPage = preset.cols * preset.rows;
  const totalPages = Math.ceil(expanded.length / perPage);

  const waFormatted = formatPhoneNice(whatsappNumber);
  const urlSafe = pdfSafeText(displayUrl);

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
      doc.roundedRect(x, y, cellW, cellH, 3.0, 3.0, 'FD');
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

    // ======================================================================
    // MODO A: SOLO QR DE TRANSFERENCIAS
    // ======================================================================
    if (item.mode === 'qr_only') {
      if (presetKey === 'large') {
        const padX = 7.0;
        const padY = 7.0;
        const qrFrameSize = Math.min(96, cellH - padY * 2);
        const qrFrameX = x + cellW - padX - qrFrameSize;
        const qrFrameY = y + (cellH - qrFrameSize) / 2;

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(isLya ? 222 : 209, isLya ? 198 : 213, isLya ? 167 : 219);
        doc.setLineWidth(0.35);
        doc.roundedRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 3.2, 3.2, 'FD');

        if (qrPng) {
          const innerPad = 4.2;
          const drawSize = qrFrameSize - innerPad * 2;
          doc.addImage(qrPng, 'PNG', qrFrameX + innerPad, qrFrameY + innerPad, drawSize, drawSize);
        }

        const leftX = x + padX;
        const leftW = qrFrameX - leftX - 6.5;
        const leftCenterX = leftX + leftW / 2;
        let cy = y + padY + 3;

        if (circularLogo) {
          const logoMm = 20;
          doc.addImage(circularLogo, 'PNG', leftCenterX - logoMm / 2, cy, logoMm, logoMm);
          cy += logoMm + 5.5;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        if (isLya) doc.setTextColor(120, 53, 15);
        else doc.setTextColor(107, 114, 128);
        doc.text('Lya Pastelería & Cafetería', leftCenterX, cy, { align: 'center' });
        cy += 9.5;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(20);
        if (isLya) doc.setTextColor(62, 39, 35);
        else doc.setTextColor(17, 24, 39);
        doc.text('Transferencias', leftCenterX, cy, { align: 'center' });
        cy += 6.5;

        const pillH = 8.6;
        if (isLya) doc.setFillColor(120, 53, 15);
        else doc.setFillColor(243, 244, 246);
        doc.roundedRect(leftX + 2, cy, leftW - 4, pillH, 2.2, 2.2, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        if (isLya) doc.setTextColor(255, 255, 255);
        else doc.setTextColor(17, 24, 39);
        doc.text('Escanea para copiar las cuentas', leftCenterX, cy + pillH * 0.66, { align: 'center' });
        cy += pillH + 5.5;

        if (showWhatsapp && waFormatted) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          if (isLya) doc.setTextColor(109, 59, 26);
          else doc.setTextColor(55, 65, 81);
          doc.text(`Comprobantes WhatsApp: ${waFormatted}`, leftCenterX, cy, { align: 'center' });
        }

        if (showUrl && urlSafe) {
          doc.setFont('courier', 'bold');
          doc.setFontSize(8.2);
          if (isLya) doc.setTextColor(93, 64, 55);
          else doc.setTextColor(55, 65, 81);
          const urlLines = doc.splitTextToSize(urlSafe, leftW);
          doc.text(urlLines[0] || urlSafe, leftCenterX, y + cellH - padY - 1.5, { align: 'center' });
        }
        return;
      }

      // Vertical: Chica (9/hoja) o Mediana (4/hoja)
      const isMedium = presetKey === 'medium';
      const padX = isMedium ? 4.2 : 2.6;
      const padY = isMedium ? 4.0 : 2.5;
      const innerX = x + padX;
      const innerW = cellW - padX * 2;
      const centerX = x + cellW / 2;

      const logoMm = isMedium ? 11.0 : 7.4;
      if (circularLogo) {
        doc.addImage(circularLogo, 'PNG', innerX, y + padY, logoMm, logoMm);
      }

      const textStartX = innerX + logoMm + (isMedium ? 2.6 : 1.7);
      const textMaxW = Math.max(15, innerW - logoMm - (isMedium ? 3.0 : 2.0));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isMedium ? 7.2 : 5.2);
      if (isLya) doc.setTextColor(120, 53, 15);
      else doc.setTextColor(107, 114, 128);
      doc.text('Lya Pastelería & Cafetería', textStartX, y + padY + (isMedium ? 3.3 : 2.2));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isMedium ? 13.5 : 9.4);
      if (isLya) doc.setTextColor(62, 39, 35);
      else doc.setTextColor(17, 24, 39);
      doc.text('Transferencias', textStartX, y + padY + (isMedium ? 9.5 : 6.4));

      let cy = y + padY + logoMm + (isMedium ? 2.4 : 1.5);

      const pillH = isMedium ? 5.8 : 4.1;
      if (isLya) doc.setFillColor(241, 230, 214);
      else doc.setFillColor(243, 244, 246);
      doc.roundedRect(innerX, cy, innerW, pillH, 1.5, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isMedium ? 8.0 : 5.6);
      if (isLya) doc.setTextColor(109, 59, 26);
      else doc.setTextColor(55, 65, 81);
      doc.text(
        isMedium ? 'Escanea para copiar las cuentas' : 'Escanea para transferir',
        centerX,
        cy + pillH * 0.7,
        { align: 'center' }
      );
      cy += pillH + (isMedium ? 2.6 : 1.6);

      const footerLinesCount =
        (showWhatsapp && waFormatted ? 1 : 0) + (showUrl && urlSafe ? 1 : 0);
      const footerH =
        footerLinesCount === 0
          ? 0.6
          : footerLinesCount * (isMedium ? 4.4 : 3.2) + (isMedium ? 1.4 : 0.8);

      const availH = y + cellH - padY - footerH - cy;
      const qrBoxSize = Math.max(18, Math.min(innerW, availH));
      const qrBoxX = centerX - qrBoxSize / 2;
      const qrBoxY = cy + Math.max(0, (availH - qrBoxSize) / 2);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(isLya ? 222 : 220, isLya ? 198 : 224, isLya ? 167 : 230);
      doc.setLineWidth(0.28);
      doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 2.0, 2.0, 'FD');

      if (qrPng) {
        const qrPad = isMedium ? 2.6 : 1.7;
        const drawSize = qrBoxSize - qrPad * 2;
        doc.addImage(qrPng, 'PNG', qrBoxX + qrPad, qrBoxY + qrPad, drawSize, drawSize);
      }

      let footerY = y + cellH - padY - 0.6;
      if (showUrl && urlSafe) {
        doc.setFont('courier', 'bold');
        doc.setFontSize(isMedium ? 7.2 : 5.0);
        if (isLya) doc.setTextColor(93, 64, 55);
        else doc.setTextColor(31, 41, 55);
        const urlLines = doc.splitTextToSize(urlSafe, innerW);
        doc.text(urlLines[0] || urlSafe, centerX, footerY, { align: 'center' });
        footerY -= isMedium ? 4.2 : 3.1;
      }

      if (showWhatsapp && waFormatted) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isMedium ? 7.4 : 5.2);
        if (isLya) doc.setTextColor(120, 53, 15);
        else doc.setTextColor(55, 65, 81);
        doc.text(`WhatsApp: ${waFormatted}`, centerX, footerY, { align: 'center' });
      }
      return;
    }

    // ======================================================================
    // MODO B: SOLO DATOS BANCARIOS (SIN QR)
    // ======================================================================
    if (item.mode === 'accounts_only') {
      const isLarge = presetKey === 'large';
      const isMedium = presetKey === 'medium';
      const padX = isLarge ? 6.0 : isMedium ? 4.0 : 2.4;
      const padY = isLarge ? 5.0 : isMedium ? 3.8 : 2.3;
      const innerX = x + padX;
      const innerW = cellW - padX * 2;

      // Cabecera
      const logoMm = isLarge ? 12.0 : isMedium ? 9.5 : 6.4;
      if (circularLogo) {
        doc.addImage(circularLogo, 'PNG', innerX, y + padY, logoMm, logoMm);
      }

      const textStartX = innerX + logoMm + (isLarge ? 3.2 : isMedium ? 2.4 : 1.6);
      const headerTitle = pdfSafeText(item.pdfTitle || 'Datos de Transferencia');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isLarge ? 8.2 : isMedium ? 6.8 : 4.9);
      if (isLya) doc.setTextColor(120, 53, 15);
      else doc.setTextColor(107, 114, 128);
      doc.text('Lya Pastelería & Cafetería', textStartX, y + padY + (isLarge ? 3.8 : isMedium ? 3.0 : 2.0));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isLarge ? 14.5 : isMedium ? 11.2 : 7.6);
      if (isLya) doc.setTextColor(62, 39, 35);
      else doc.setTextColor(17, 24, 39);
      const titleLines = doc.splitTextToSize(headerTitle, innerW - logoMm - 4);
      doc.text(titleLines[0] || headerTitle, textStartX, y + padY + (isLarge ? 10.2 : isMedium ? 8.2 : 5.6));

      const bodyTop = y + padY + logoMm + (isLarge ? 4.0 : isMedium ? 2.8 : 1.8);
      const noticeH = showWhatsapp
        ? isLarge
          ? 14.0
          : isMedium
            ? 12.5
            : 7.4
        : 0;
      const bodyH = y + cellH - padY - noticeH - (noticeH > 0 ? 2.0 : 0) - bodyTop;

      drawAccountsList(doc, item.accounts, {
        x: innerX,
        y: bodyTop,
        w: innerW,
        h: Math.max(14, bodyH),
        isLya,
        density: isLarge ? 'large_wide' : isMedium ? 'medium' : 'compact',
      });

      // Aviso WhatsApp y Concepto al pie
      if (showWhatsapp) {
        const ny = y + cellH - padY - noticeH;
        if (isLya) {
          doc.setFillColor(241, 230, 214);
          doc.setTextColor(109, 59, 26);
        } else {
          doc.setFillColor(243, 244, 246);
          doc.setTextColor(55, 65, 81);
        }
        doc.roundedRect(innerX, ny, innerW, noticeH, 1.8, 1.8, 'F');

        const noticeText =
          presetKey === 'compact'
            ? waFormatted
              ? `Comprobante WhatsApp: ${waFormatted}`
              : 'Muestra tu comprobante al mesero.'
            : waFormatted
              ? `En concepto escribe tu Mesa o Nombre. Envia tu comprobante al WhatsApp ${waFormatted} o muestralo a tu mesero.`
              : 'Importante: En el concepto escribe tu numero de Mesa o Nombre y muestra tu comprobante al mesero.';

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isLarge ? 8.2 : isMedium ? 6.6 : 4.9);
        const lines = doc.splitTextToSize(pdfSafeText(noticeText), innerW - 4);
        const lineH = isLarge ? 4.0 : isMedium ? 3.2 : 2.4;
        const maxNoticeLines = presetKey === 'compact' ? 2 : 3;
        const shown = lines.slice(0, maxNoticeLines);
        const startTextY = ny + (noticeH - shown.length * lineH) / 2 + lineH * 0.76;
        shown.forEach((line, idx) => {
          doc.text(line, innerX + innerW / 2, startTextY + idx * lineH, { align: 'center' });
        });
      }
      return;
    }

    // ======================================================================
    // MODO C: COMBO (DATOS BANCARIOS + QR EN LA MISMA TARJETA)
    // ======================================================================
    if (presetKey === 'large') {
      // Grande (2/hoja · parador): Izquierda Cuentas + Aviso, Derecha QR
      const padX = 6.0;
      const padY = 5.5;
      const rightColW = 60.0;
      const rightX = x + cellW - padX - rightColW;
      const leftX = x + padX;
      const leftW = rightX - leftX - 5.5;

      // Columna derecha: tarjeta QR dedicada
      const qrBoxSize = 54.0;
      const qrBoxX = rightX + (rightColW - qrBoxSize) / 2;
      const qrBoxY = y + padY + 12.0;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      if (isLya) doc.setTextColor(120, 53, 15);
      else doc.setTextColor(17, 24, 39);
      doc.text('Escanea para copiar', rightX + rightColW / 2, y + padY + 6.5, { align: 'center' });

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(isLya ? 222 : 209, isLya ? 198 : 213, isLya ? 167 : 219);
      doc.setLineWidth(0.35);
      doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 2.8, 2.8, 'FD');

      if (qrPng) {
        const qrPad = 3.0;
        doc.addImage(qrPng, 'PNG', qrBoxX + qrPad, qrBoxY + qrPad, qrBoxSize - qrPad * 2, qrBoxSize - qrPad * 2);
      }

      let rightFootY = qrBoxY + qrBoxSize + 6.0;
      if (showUrl && urlSafe) {
        doc.setFont('courier', 'bold');
        doc.setFontSize(6.6);
        if (isLya) doc.setTextColor(93, 64, 55);
        else doc.setTextColor(55, 65, 81);
        const urlLines = doc.splitTextToSize(urlSafe, rightColW);
        doc.text(urlLines[0] || urlSafe, rightX + rightColW / 2, rightFootY, { align: 'center' });
        rightFootY += 5.5;
      }

      if (showWhatsapp && waFormatted) {
        if (isLya) {
          doc.setFillColor(120, 53, 15);
          doc.setTextColor(255, 255, 255);
        } else {
          doc.setFillColor(243, 244, 246);
          doc.setTextColor(17, 24, 39);
        }
        doc.roundedRect(rightX + 2, rightFootY - 1, rightColW - 4, 12.5, 2.0, 2.0, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.text('WhatsApp Comprobantes', rightX + rightColW / 2, rightFootY + 3.8, { align: 'center' });
        doc.setFontSize(8.4);
        doc.text(waFormatted, rightX + rightColW / 2, rightFootY + 8.8, { align: 'center' });
      }

      // Columna izquierda: Cabecera + Lista de cuentas
      const logoMm = 11.5;
      if (circularLogo) {
        doc.addImage(circularLogo, 'PNG', leftX, y + padY, logoMm, logoMm);
      }

      const textStartX = leftX + logoMm + 3.0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      if (isLya) doc.setTextColor(120, 53, 15);
      else doc.setTextColor(107, 114, 128);
      doc.text('Lya Pastelería & Cafetería', textStartX, y + padY + 3.6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      if (isLya) doc.setTextColor(62, 39, 35);
      else doc.setTextColor(17, 24, 39);
      const comboTitle = pdfSafeText(item.pdfTitle || 'Datos de Transferencia');
      doc.text(comboTitle, textStartX, y + padY + 9.8);

      const accountsTop = y + padY + logoMm + 3.8;
      const accountsH = y + cellH - padY - accountsTop;
      drawAccountsList(doc, item.accounts, {
        x: leftX,
        y: accountsTop,
        w: leftW,
        h: Math.max(20, accountsH),
        isLya,
        density: 'medium',
      });
      return;
    }

    // Combo Vertical: Mediana (4/hoja) y Chica (9/hoja)
    const isMedium = presetKey === 'medium';
    const padX = isMedium ? 3.8 : 2.3;
    const padY = isMedium ? 3.4 : 2.1;
    const innerX = x + padX;
    const innerW = cellW - padX * 2;

    const logoMm = isMedium ? 8.8 : 6.0;
    if (circularLogo) {
      doc.addImage(circularLogo, 'PNG', innerX, y + padY, logoMm, logoMm);
    }

    const textStartX = innerX + logoMm + (isMedium ? 2.2 : 1.4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isMedium ? 6.4 : 4.7);
    if (isLya) doc.setTextColor(120, 53, 15);
    else doc.setTextColor(107, 114, 128);
    doc.text('Lya Pastelería & Cafetería', textStartX, y + padY + (isMedium ? 2.8 : 1.9));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isMedium ? 10.6 : 7.2);
    if (isLya) doc.setTextColor(62, 39, 35);
    else doc.setTextColor(17, 24, 39);
    const comboTitle = pdfSafeText(item.pdfTitle || 'Datos de Transferencia');
    const cTitleLines = doc.splitTextToSize(comboTitle, innerW - logoMm - 3);
    doc.text(cTitleLines[0] || comboTitle, textStartX, y + padY + (isMedium ? 7.6 : 5.2));

    const qrStripH = isMedium ? 31.0 : 21.5;
    const bodyTop = y + padY + logoMm + (isMedium ? 2.2 : 1.4);
    const bodyH = y + cellH - padY - qrStripH - (isMedium ? 2.4 : 1.6) - bodyTop;

    drawAccountsList(doc, item.accounts, {
      x: innerX,
      y: bodyTop,
      w: innerW,
      h: Math.max(14, bodyH),
      isLya,
      density: isMedium ? 'medium' : 'compact',
    });

    // Franja inferior: Texto + QR a la derecha
    const stripY = y + cellH - padY - qrStripH;
    const qrFrameSize = qrStripH;
    const qrFrameX = x + cellW - padX - qrFrameSize;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(isLya ? 222 : 210, isLya ? 198 : 214, isLya ? 167 : 220);
    doc.setLineWidth(0.25);
    doc.roundedRect(qrFrameX, stripY, qrFrameSize, qrFrameSize, 1.6, 1.6, 'FD');

    if (qrPng) {
      const qrPad = isMedium ? 1.8 : 1.2;
      doc.addImage(
        qrPng,
        'PNG',
        qrFrameX + qrPad,
        stripY + qrPad,
        qrFrameSize - qrPad * 2,
        qrFrameSize - qrPad * 2
      );
    }

    const leftStripW = qrFrameX - innerX - 2.2;
    if (isLya) doc.setFillColor(241, 230, 214);
    else doc.setFillColor(243, 244, 246);
    doc.roundedRect(innerX, stripY, leftStripW, qrStripH, 1.8, 1.8, 'F');

    let sy = stripY + (isMedium ? 5.4 : 4.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isMedium ? 7.6 : 5.4);
    if (isLya) doc.setTextColor(120, 53, 15);
    else doc.setTextColor(17, 24, 39);
    doc.text('Escanea para copiar', innerX + 2.0, sy);
    sy += isMedium ? 4.4 : 3.2;

    if (showWhatsapp && waFormatted) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isMedium ? 7.0 : 4.9);
      if (isLya) doc.setTextColor(62, 39, 35);
      else doc.setTextColor(55, 65, 81);
      const waLines = doc.splitTextToSize(`WhatsApp: ${waFormatted}`, leftStripW - 3.5);
      waLines.slice(0, 2).forEach((ln) => {
        doc.text(ln, innerX + 2.0, sy);
        sy += isMedium ? 3.5 : 2.6;
      });
    } else if (showWhatsapp) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isMedium ? 6.5 : 4.7);
      if (isLya) doc.setTextColor(109, 59, 26);
      else doc.setTextColor(75, 85, 99);
      const hintLines = doc.splitTextToSize(
        'Muestra tu comprobante al mesero.',
        leftStripW - 3.5
      );
      hintLines.slice(0, 2).forEach((ln) => {
        doc.text(ln, innerX + 2.0, sy);
        sy += isMedium ? 3.4 : 2.5;
      });
    }

    if (showUrl && urlSafe) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(isMedium ? 5.8 : 4.2);
      if (isLya) doc.setTextColor(93, 64, 55);
      else doc.setTextColor(55, 65, 81);
      const urlLines = doc.splitTextToSize(urlSafe, leftStripW - 3.5);
      doc.text(urlLines[0] || urlSafe, innerX + 2.0, stripY + qrStripH - (isMedium ? 2.4 : 1.7));
    }
  });

  const themeSlug = isLya ? 'ColorLya' : 'AhorroTinta';
  doc.save(`${filePrefix}-Carta-${expanded.length}tarjetas-${themeSlug}.pdf`);

  return {
    totalLabels: expanded.length,
    totalPages,
  };
};