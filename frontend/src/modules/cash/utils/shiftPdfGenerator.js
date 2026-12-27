// frontend/src/modules/cash/utils/shiftPdfGenerator.js
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JsBarcode from 'jsbarcode';
import logoLyA from '../../../assets/logo.jpeg';
import {
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
  toCents,
  fromCents,
} from './shiftFormatters';
import { MEXICO_TIMEZONE } from '../../../utils/dateUtils';

// Paleta multicolor oficial homologada con Reportes de Inteligencia de Negocios
const LYA_COLORS = {
  headerBg: [250, 246, 240],
  headerBorder: [222, 198, 167],
  brandEyebrow: [120, 53, 15],
  titleDark: [62, 39, 35],
  subtitleWarm: [109, 59, 26],
  gridLine: [226, 232, 240],
  rowAlt: [248, 250, 252],
  textMain: [30, 41, 59],
  textStrong: [15, 23, 42],
  textMuted: [100, 116, 139],
  // Colores por sección (idénticos a Reportes)
  brownHead: [120, 53, 15],
  brownLine: [160, 100, 62],
  emeraldHead: [16, 185, 129],
  emeraldLine: [110, 231, 183],
  blueHead: [59, 130, 246],
  blueLine: [147, 197, 253],
  redHead: [239, 68, 68],
  redLine: [252, 165, 165],
  purpleHead: [139, 92, 246],
  purpleLine: [196, 181, 253],
  amberHead: [217, 119, 6],
  amberLine: [252, 211, 77],
  espressoHead: [74, 43, 41],
  espressoLine: [130, 96, 93],
};

const runAutoTable = (doc, options) => {
  if (typeof autoTable === 'function') {
    return autoTable(doc, options);
  }
  if (typeof doc.autoTable === 'function') {
    return doc.autoTable(options);
  }
  throw new Error('No se pudo inicializar jspdf-autotable');
};

const formatEmittedTimestamp = (date = new Date()) => {
  const fecha = date.toLocaleDateString('es-MX', {
    timeZone: MEXICO_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hora = date.toLocaleTimeString('en-US', {
    timeZone: MEXICO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${fecha} · ${hora}`;
};

const loadCircularLogoDataUrl = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 240;
        const radius = size / 2 - 6;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);

        const scale = Math.max((radius * 2) / img.width, (radius * 2) / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        ctx.restore();

        ctx.beginPath();
        ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#78350F';
        ctx.stroke();

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

const generateBarcodeDataUrl = (value) => {
  try {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, String(value || ''), {
      format: 'CODE128',
      width: 2.2,
      height: 50,
      displayValue: true,
      font: 'monospace',
      fontOptions: 'bold',
      fontSize: 14,
      textMargin: 4,
      margin: 8,
      background: '#ffffff',
      lineColor: '#0f172a',
    });
    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  }
};

const getDiffTheme = (difference) => {
  const cents = toCents(difference);
  const absText = formatMXN(Math.abs(fromCents(cents)));

  if (cents === 0) {
    return {
      label: 'CUADRADO',
      signedText: '$0.00',
      desc: 'El efectivo físico coincide exactamente con el esperado por el sistema.',
      bg: [240, 253, 244],
      border: [134, 239, 172],
      badgeBg: [22, 163, 74],
      accent: [21, 128, 61],
    };
  }
  if (cents < 0) {
    return {
      label: 'FALTANTE',
      signedText: `-${absText}`,
      desc: 'Faltó efectivo en cajón respecto al monto esperado por el sistema.',
      bg: [254, 242, 242],
      border: [252, 165, 165],
      badgeBg: [220, 38, 38],
      accent: [185, 28, 28],
    };
  }
  return {
    label: 'SOBRANTE',
    signedText: `+${absText}`,
    desc: 'Sobró efectivo en cajón respecto al monto esperado por el sistema.',
    bg: [255, 251, 235],
    border: [252, 211, 77],
    badgeBg: [217, 119, 6],
    accent: [180, 83, 9],
  };
};

const makeHeadStyles = (fillColor, lineColor) => ({
  fillColor,
  textColor: [255, 255, 255],
  fontStyle: 'bold',
  fontSize: 8.5,
  cellPadding: { top: 2.8, right: 3.5, bottom: 2.8, left: 3.5 },
  lineColor,
  lineWidth: 0.22,
});

export const downloadShiftPdf = async (shift) => {
  if (!shift) return;

  const folio = String(shift.folio || 'SIN-FOLIO').trim().toUpperCase();
  const opener = getUserShortName(shift.opener);
  const closer = getUserShortName(shift.closer);
  const openedAtStr = formatMexicoDateTime(shift.openedAt);
  const closedAtStr = formatMexicoDateTime(shift.closedAt);
  const emittedStr = formatEmittedTimestamp(new Date());
  const diffTheme = getDiffTheme(shift.difference);

  const cashNetTotal = fromCents(
    toCents(shift.cashSalesTotal) - toCents(shift.cashRefundsTotal)
  );

  const participants = Array.isArray(shift.auditSnapshot?.byUser)
    ? shift.auditSnapshot.byUser
    : [];
  const activeIncomeCount = shift.auditSnapshot?.activeIncomeCount ?? 0;

  const denomsUsed = Array.isArray(shift.denominations)
    ? shift.denominations.filter((d) => Number(d.count) > 0)
    : [];
  const totalPieces = denomsUsed.reduce((sum, d) => sum + (Number(d.count) || 0), 0);

  const [logoDataUrl, barcodeObj] = await Promise.all([
    loadCircularLogoDataUrl(logoLyA),
    Promise.resolve(generateBarcodeDataUrl(folio)),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const marginTop = 12;
  const marginBottom = 18;
  const usableWidth = pageWidth - marginX * 2;
  const maxY = pageHeight - marginBottom;

  let cursorY = marginTop;

  const ensureSpace = (neededMm) => {
    if (cursorY + neededMm > maxY && cursorY > marginTop) {
      doc.addPage();
      cursorY = 16;
    }
  };

  const drawSectionTitle = (title, rightHint = '') => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...LYA_COLORS.titleDark);
    doc.text(title, marginX, cursorY);

    if (rightHint) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...LYA_COLORS.subtitleWarm);
      doc.text(rightHint, pageWidth - marginX, cursorY, { align: 'right' });
    }
    cursorY += 3.5;
  };

  const baseBodyStyles = {
    fontSize: 8.5,
    textColor: LYA_COLORS.textMain,
    cellPadding: { top: 2.5, right: 3.5, bottom: 2.5, left: 3.5 },
    lineColor: LYA_COLORS.gridLine,
    lineWidth: 0.25,
    valign: 'middle',
    overflow: 'linebreak',
  };

  // =========================================================================
  // 1. ENCABEZADO ESTILO REPORTES (Tarjeta crema + Logo circular, sin folio repetido)
  // =========================================================================
  const headerH = 24;
  doc.setFillColor(...LYA_COLORS.headerBg);
  doc.setDrawColor(...LYA_COLORS.headerBorder);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cursorY, usableWidth, headerH, 3.5, 3.5, 'FD');

  const logoSize = 18;
  const logoX = marginX + 4;
  const logoY = cursorY + (headerH - logoSize) / 2;

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', logoX, logoY, logoSize, logoSize);
  } else {
    doc.setFillColor(...LYA_COLORS.brownHead);
    doc.circle(logoX + logoSize / 2, logoY + logoSize / 2, logoSize / 2, 'F');
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text('LyA', logoX + logoSize / 2, logoY + logoSize / 2 + 1.5, { align: 'center' });
  }

  const textX = logoX + logoSize + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...LYA_COLORS.brandEyebrow);
  doc.text('LYA PASTELERÍA & CAFETERÍA', textX, cursorY + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...LYA_COLORS.titleDark);
  doc.text('Reporte Oficial de Corte de Caja', textX, cursorY + 13.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...LYA_COLORS.subtitleWarm);
  doc.text(`Turno: ${openedAtStr} al ${closedAtStr}`, textX, cursorY + 19.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...LYA_COLORS.textMuted);
  doc.text(`Emitido: ${emittedStr}`, pageWidth - marginX - 4, cursorY + 19.6, { align: 'right' });

  cursorY += headerH + 6;

  // =========================================================================
  // 2. RESPONSABLES DEL TURNO (Café LyA)
  // =========================================================================
  runAutoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableWidth,
    theme: 'grid',
    head: [['Responsable de Apertura', 'Responsable de Cierre']],
    body: [[opener, closer]],
    headStyles: makeHeadStyles(LYA_COLORS.brownHead, LYA_COLORS.brownLine),
    bodyStyles: {
      ...baseBodyStyles,
      fontStyle: 'bold',
      fontSize: 9,
      textColor: LYA_COLORS.textStrong,
    },
    columnStyles: {
      0: { cellWidth: usableWidth / 2 },
      1: { cellWidth: usableWidth / 2 },
    },
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 5.5;

  // =========================================================================
  // 3. RESULTADO DEL ARQUEO (Semáforo visual)
  // =========================================================================
  const heroH = 24.5;
  ensureSpace(heroH + 4);

  doc.setFillColor(...diffTheme.bg);
  doc.setDrawColor(...diffTheme.border);
  doc.setLineWidth(0.45);
  doc.roundedRect(marginX, cursorY, usableWidth, heroH, 3.5, 3.5, 'FD');

  const pillText = `RESULTADO DEL ARQUEO: ${diffTheme.label}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  const pillW = doc.getTextWidth(pillText) + 8;
  doc.setFillColor(...diffTheme.badgeBg);
  doc.roundedRect(marginX + 4.5, cursorY + 3.2, pillW, 5.4, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(pillText, marginX + 4.5 + pillW / 2, cursorY + 6.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18.5);
  doc.setTextColor(...diffTheme.accent);
  doc.text(diffTheme.signedText, marginX + 4.5, cursorY + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.7);
  doc.setTextColor(71, 85, 105);
  doc.text(doc.splitTextToSize(diffTheme.desc, 86), marginX + 4.5, cursorY + 21.2);

  const kpiGap = 2.5;
  const kpiW = 28.5;
  const kpiH = 16;
  const kpiY = cursorY + (heroH - kpiH) / 2;
  const kpiStartX = pageWidth - marginX - 4.5 - (kpiW * 3 + kpiGap * 2);

  [
    { label: 'FONDO INICIAL', val: formatMXN(shift.openingAmount) },
    { label: 'ESPERADO', val: formatMXN(shift.expectedCash) },
    { label: 'CONTADO', val: formatMXN(shift.countedAmount) },
  ].forEach((k, idx) => {
    const x = kpiStartX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...LYA_COLORS.gridLine);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiW, kpiH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...LYA_COLORS.textMuted);
    doc.text(k.label, x + kpiW / 2, kpiY + 5.4, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.4);
    doc.setTextColor(...LYA_COLORS.textStrong);
    doc.text(k.val, x + kpiW / 2, kpiY + 12, { align: 'center' });
  });

  cursorY += heroH + 7;

  // =========================================================================
  // 4. CAJÓN FÍSICO (EFECTIVO) — Verde Esmeralda (como Ingresos Diarios)
  // =========================================================================
  drawSectionTitle('Resumen de Cajón Físico (Efectivo)');

  runAutoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableWidth,
    theme: 'grid',
    head: [['Concepto de Efectivo', 'Monto ($)']],
    body: [
      ['Fondo Inicial de Apertura', formatMXN(shift.openingAmount)],
      ['(+) Cobros en Efectivo', `+${formatMXN(shift.cashSalesTotal)}`],
      ['(-) Devoluciones en Efectivo', `-${formatMXN(shift.cashRefundsTotal)}`],
      ['(=) Efectivo Esperado en Cajón', formatMXN(shift.expectedCash)],
      ['Efectivo Contado Físico Declarado', formatMXN(shift.countedAmount)],
      [`Diferencia del Arqueo (${diffTheme.label})`, diffTheme.signedText],
    ],
    headStyles: makeHeadStyles(LYA_COLORS.emeraldHead, LYA_COLORS.emeraldLine),
    bodyStyles: baseBodyStyles,
    alternateRowStyles: { fillColor: LYA_COLORS.rowAlt },
    columnStyles: {
      0: { cellWidth: usableWidth * 0.72, fontStyle: 'bold', textColor: LYA_COLORS.strong },
      1: { cellWidth: usableWidth * 0.28, halign: 'right', fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index === 1) {
        data.cell.styles.halign = 'right';
      }
      if (data.section !== 'body') return;
      if (data.row.index === 1 && data.column.index === 1) {
        data.cell.styles.textColor = [21, 128, 61];
      }
      if (data.row.index === 2 && data.column.index === 1) {
        data.cell.styles.textColor = [185, 28, 28];
      }
      if (data.row.index === 3 || data.row.index === 4) {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = LYA_COLORS.textStrong;
      }
      if (data.row.index === 5) {
        data.cell.styles.fillColor = diffTheme.bg;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = diffTheme.accent;
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 7;

  // =========================================================================
  // 5. DESGLOSE POR DEPARTAMENTO Y TRANSFERENCIAS — Azul (como Métodos de Pago)
  // =========================================================================
  drawSectionTitle('Desglose por Departamento y Transferencias');

  runAutoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableWidth,
    theme: 'grid',
    head: [['Método de Pago', 'Cafetería ($)', 'Pastelería ($)', 'Total ($)']],
    body: [
      [
        'Efectivo Neto del Turno',
        formatMXN(shift.cafeteriaCashTotal),
        formatMXN(shift.pasteleriaCashTotal),
        formatMXN(cashNetTotal),
      ],
      [
        'Transferencias Bancarias (Solo Banco)',
        formatMXN(shift.transferCafeteriaTotal),
        formatMXN(shift.transferPasteleriaTotal),
        formatMXN(shift.transferTotal),
      ],
    ],
    headStyles: makeHeadStyles(LYA_COLORS.blueHead, LYA_COLORS.blueLine),
    bodyStyles: baseBodyStyles,
    alternateRowStyles: { fillColor: LYA_COLORS.rowAlt },
    columnStyles: {
      0: { cellWidth: usableWidth * 0.43, fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
      1: { cellWidth: usableWidth * 0.19, halign: 'right' },
      2: { cellWidth: usableWidth * 0.19, halign: 'right' },
      3: { cellWidth: usableWidth * 0.19, halign: 'right', fontStyle: 'bold', textColor: [21, 128, 61] },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 1) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.row.index === 1) {
        data.cell.styles.fillColor = [239, 246, 255];
        if (data.column.index === 3) {
          data.cell.styles.textColor = [29, 78, 216];
        }
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 2;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.3);
  doc.setTextColor(...LYA_COLORS.textMuted);
  doc.text(
    '* Las transferencias no se suman al cajón físico; verificar depósitos directamente en la app bancaria.',
    marginX,
    cursorY + 2
  );
  cursorY += 7.5;

  // =========================================================================
  // 6. AUDITORÍA DE OPERACIONES Y CANCELACIONES — Rojo (como Gastos / Alertas)
  // =========================================================================
  drawSectionTitle('Auditoría de Operaciones y Cancelaciones');

  runAutoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableWidth,
    theme: 'grid',
    head: [['Indicador de Auditoría', 'Movimientos', 'Monto ($)']],
    body: [
      ['Cobros Activos Procesados en el Turno', String(activeIncomeCount), '—'],
      ['Cancelaciones Registradas', String(shift.cancelledCount || 0), formatMXN(shift.cancelledAmount)],
      ['Devoluciones Aplicadas', String(shift.refundsCount || 0), formatMXN(shift.refundsAmount)],
    ],
    headStyles: makeHeadStyles(LYA_COLORS.redHead, LYA_COLORS.redLine),
    bodyStyles: baseBodyStyles,
    alternateRowStyles: { fillColor: LYA_COLORS.rowAlt },
    columnStyles: {
      0: { cellWidth: usableWidth * 0.56, fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
      1: { cellWidth: usableWidth * 0.20, halign: 'center', fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
      2: { cellWidth: usableWidth * 0.24, halign: 'right', fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 1) data.cell.styles.halign = 'center';
        if (data.column.index === 2) data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && (data.row.index === 1 || data.row.index === 2) && data.column.index === 2) {
        const val = data.row.index === 1 ? Number(shift.cancelledAmount || 0) : Number(shift.refundsAmount || 0);
        if (val > 0) data.cell.styles.textColor = [185, 28, 28];
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 7;

  // =========================================================================
  // 7. PARTICIPACIÓN EN COBROS DEL TURNO — Morado (como Pastelería)
  // =========================================================================
  if (participants.length > 0) {
    drawSectionTitle(`Participación en Cobros del Turno (${participants.length})`);

    runAutoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      tableWidth: usableWidth,
      theme: 'grid',
      head: [['Personal', 'Cobros', 'Efectivo Neto ($)', 'Transferencias ($)', 'Cancel.']],
      body: participants.map((p) => [
        p.fullName || p.username || 'Sistema',
        String(p.operationsCount ?? 0),
        formatMXN(p.cashNet),
        formatMXN(p.transfers),
        String(p.cancelledCount ?? 0),
      ]),
      headStyles: makeHeadStyles(LYA_COLORS.purpleHead, LYA_COLORS.purpleLine),
      bodyStyles: baseBodyStyles,
      alternateRowStyles: { fillColor: LYA_COLORS.rowAlt },
      columnStyles: {
        0: { cellWidth: usableWidth * 0.38, fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
        1: { cellWidth: usableWidth * 0.13, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: usableWidth * 0.19, halign: 'right', fontStyle: 'bold', textColor: [21, 128, 61] },
        3: { cellWidth: usableWidth * 0.19, halign: 'right', fontStyle: 'bold', textColor: [29, 78, 216] },
        4: { cellWidth: usableWidth * 0.11, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'head') {
          if (data.column.index === 1 || data.column.index === 4) data.cell.styles.halign = 'center';
          if (data.column.index === 2 || data.column.index === 3) data.cell.styles.halign = 'right';
        }
      },
    });

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 7;
  }

  // =========================================================================
  // 8. DESGLOSE DE DENOMINACIONES DECLARADAS — Ámbar (como Origen Pastelería)
  // =========================================================================
  drawSectionTitle(
    `Desglose de Denominaciones Declaradas (${totalPieces} piezas)`,
    `Total Contado: ${formatMXN(shift.countedAmount)}`
  );

  if (denomsUsed.length === 0) {
    ensureSpace(10);
    doc.setFillColor(...LYA_COLORS.rowAlt);
    doc.setDrawColor(...LYA_COLORS.gridLine);
    doc.roundedRect(marginX, cursorY, usableWidth, 9, 2, 2, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...LYA_COLORS.textMuted);
    doc.text('Se declararon $0.00 en efectivo físico (0 piezas registradas).', marginX + 4, cursorY + 5.7);
    cursorY += 14;
  } else {
    const denomRows = denomsUsed.map((d) => [
      Number(d.denom) >= 20 ? 'Billete' : 'Moneda',
      `$${Number(d.denom) < 1 ? '0.50' : Number(d.denom).toLocaleString('es-MX')}`,
      String(d.count),
      formatMXN(d.subtotal),
    ]);

    denomRows.push([
      'TOTAL DECLARADO',
      `${denomsUsed.length} denom.`,
      `${totalPieces} pzas`,
      formatMXN(shift.countedAmount),
    ]);

    runAutoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      tableWidth: usableWidth,
      theme: 'grid',
      head: [['Tipo', 'Denominación', 'Piezas', 'Subtotal ($)']],
      body: denomRows,
      headStyles: makeHeadStyles(LYA_COLORS.amberHead, LYA_COLORS.amberLine),
      bodyStyles: baseBodyStyles,
      alternateRowStyles: { fillColor: LYA_COLORS.rowAlt },
      columnStyles: {
        0: { cellWidth: usableWidth * 0.28, fontStyle: 'bold', textColor: LYA_COLORS.textStrong },
        1: { cellWidth: usableWidth * 0.24, halign: 'right', fontStyle: 'bold' },
        2: { cellWidth: usableWidth * 0.20, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: usableWidth * 0.28, halign: 'right', fontStyle: 'bold', textColor: [21, 128, 61] },
      },
      didParseCell: (data) => {
        if (data.section === 'head') {
          if (data.column.index === 1 || data.column.index === 3) data.cell.styles.halign = 'right';
          if (data.column.index === 2) data.cell.styles.halign = 'center';
        }
        if (data.section === 'body' && data.row.index === denomRows.length - 1) {
          data.cell.styles.fillColor = [254, 243, 199];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [120, 53, 15];
        }
      },
    });

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 7;
  }

  // =========================================================================
  // 9. OBSERVACIONES DEL TURNO — Café Espresso (como Cafetería)
  // =========================================================================
  if (shift.openingNotes || shift.closingNotes) {
    drawSectionTitle('Observaciones del Turno');

    const noteRows = [];
    if (shift.openingNotes) noteRows.push(['Nota de Apertura', String(shift.openingNotes).trim()]);
    if (shift.closingNotes) noteRows.push(['Observaciones de Cierre', String(shift.closingNotes).trim()]);

    runAutoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      tableWidth: usableWidth,
      theme: 'grid',
      head: [['Tipo de Nota', 'Detalle']],
      body: noteRows,
      headStyles: makeHeadStyles(LYA_COLORS.espressoHead, LYA_COLORS.espressoLine),
      bodyStyles: baseBodyStyles,
      columnStyles: {
        0: { cellWidth: 46, fontStyle: 'bold', fillColor: LYA_COLORS.rowAlt, textColor: LYA_COLORS.textStrong },
        1: { cellWidth: usableWidth - 46 },
      },
    });

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 7;
  }

  // =========================================================================
  // 10. FIRMAS + CÓDIGO DE BARRAS (Única ubicación del Folio)
  // =========================================================================
  ensureSpace(36);
  doc.setDrawColor(...LYA_COLORS.gridLine);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 5;

  const sigAreaWidth = 114;
  const sigGap = 8;
  const singleSigW = (sigAreaWidth - sigGap) / 2;
  const sigLineY = cursorY + 15.5;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(marginX, sigLineY, marginX + singleSigW, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...LYA_COLORS.textStrong);
  const closerLines = doc.splitTextToSize(closer, singleSigW);
  doc.text(closerLines, marginX + singleSigW / 2, sigLineY + 4.2, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...LYA_COLORS.textMuted);
  doc.text(
    'ENTREGÓ · RESPONSABLE DE CIERRE',
    marginX + singleSigW / 2,
    sigLineY + 4.2 + closerLines.length * 3.8 + 0.5,
    { align: 'center' }
  );

  const sig2X = marginX + singleSigW + sigGap;
  doc.setDrawColor(148, 163, 184);
  doc.line(sig2X, sigLineY, sig2X + singleSigW, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...LYA_COLORS.textStrong);
  doc.text('Administración / Dueño', sig2X + singleSigW / 2, sigLineY + 4.2, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...LYA_COLORS.textMuted);
  doc.text('REVISÓ Y VALIDÓ', sig2X + singleSigW / 2, sigLineY + 8.5, { align: 'center' });

  const bcBoxW = 66;
  const bcBoxH = 28;
  const bcBoxX = pageWidth - marginX - bcBoxW;
  doc.setFillColor(...LYA_COLORS.headerBg);
  doc.setDrawColor(...LYA_COLORS.headerBorder);
  doc.setLineWidth(0.35);
  doc.roundedRect(bcBoxX, cursorY, bcBoxW, bcBoxH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...LYA_COLORS.brandEyebrow);
  doc.text('FOLIO DE AUDITORÍA', bcBoxX + bcBoxW / 2, cursorY + 4.3, { align: 'center' });

  if (barcodeObj?.dataUrl) {
    const maxBcW = bcBoxW - 8;
    const maxBcH = 16;
    const ratio = barcodeObj.width / barcodeObj.height;
    let drawW = maxBcW;
    let drawH = drawW / ratio;
    if (drawH > maxBcH) {
      drawH = maxBcH;
      drawW = drawH * ratio;
    }
    doc.addImage(
      barcodeObj.dataUrl,
      'PNG',
      bcBoxX + (bcBoxW - drawW) / 2,
      cursorY + 6.2,
      drawW,
      drawH
    );
  } else {
    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...LYA_COLORS.textStrong);
    doc.text(folio, bcBoxX + bcBoxW / 2, cursorY + 15.5, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...LYA_COLORS.textMuted);
  doc.text('Documento inmutable verificado', bcBoxX + bcBoxW / 2, cursorY + 25.6, {
    align: 'center',
  });

  // =========================================================================
  // 11. PIE DE PÁGINA MINIMALISTA (Idéntico a Reportes)
  // =========================================================================
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LYA_COLORS.gridLine);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...LYA_COLORS.textMuted);
    doc.text('Lya Pastelería & Cafetería · Reporte Confidencial', marginX, pageHeight - 7.8);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - marginX, pageHeight - 7.8, {
      align: 'right',
    });
  }

  doc.save(`Corte_Caja_LyA_${folio}.pdf`);
};