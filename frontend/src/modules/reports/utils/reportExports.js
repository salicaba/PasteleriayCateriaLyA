// frontend/src/modules/reports/utils/reportExports.js
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import logoLya from '../../../assets/logo.jpeg';
import client from '../../../api/client';
import { MEXICO_TIMEZONE } from '../../../utils/dateUtils';

export const OPEX_TRANSLATIONS = {
  PAYROLL: 'Nómina / Sueldos',
  UTILITIES: 'Servicios (Luz, Agua, Gas)',
  MAINTENANCE: 'Mantenimiento',
  SUPPLIES: 'Artículos de Limpieza',
  MARKETING: 'Publicidad',
  OTHER: 'Otros Gastos',
  REFUND: 'Reembolsos / Devoluciones',
  NONE: 'Sin Categoría',
};

const PDF_TEXT = {
  strong: [15, 23, 42],
  main: [30, 41, 59],
  muted: [100, 116, 139],
  emerald: [21, 128, 61],
  blue: [29, 78, 216],
  red: [185, 28, 28],
  amber: [180, 83, 9],
};

export const formatReportMoney = (val) => {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-$${abs}` : `$${abs}`;
};

export const formatMexicoReportDateTime = (dateInput = new Date()) => {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const fecha = d.toLocaleDateString('es-MX', {
    timeZone: MEXICO_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hora = d.toLocaleTimeString('en-US', {
    timeZone: MEXICO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${fecha} · ${hora}`;
};

export const buildSavedReportShareUrl = (report) => {
  if (!report?.id || !report?.shareSig) return '';
  let apiBase = (
    client?.defaults?.baseURL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:4000/api'
  )
    .trim()
    .replace(/\/+$/, '');

  if (apiBase.startsWith('/') && typeof window !== 'undefined') {
    apiBase = `${window.location.origin}${apiBase}`;
  }

  return `${apiBase}/reports/saved/${report.id}/share?sig=${encodeURIComponent(report.shareSig)}`;
};

export const buildSavedReportWhatsAppUrl = (report, targetPhone = '') => {
  if (!report) return '#';

  const shareUrl = buildSavedReportShareUrl(report);
  const netProfit = Number(report.netProfit ?? report.snapshot?.kpis?.netProfit ?? 0);
  const totalIncome = Number(report.totalIncome ?? report.snapshot?.kpis?.totalIncome ?? 0);
  const totalOpex = Number(report.totalOpex ?? report.snapshot?.kpis?.totalOpex ?? 0);
  const totalMermas = Number(report.totalMermas ?? report.snapshot?.kpis?.totalMermas ?? 0);
  const ticketPromedio = Number(report.ticketPromedio ?? report.snapshot?.kpis?.ticketPromedio ?? 0);
  const profitEmoji = netProfit >= 0 ? '📈' : '📉';

  const lines = [
    '📊 *REPORTE FINANCIERO — Pastelería y Cafetería 𝓛𝔂𝓪*',
    `🏷️ *Reporte:* ${report.title}`,
    `📅 *Periodo:* ${report.periodLabel}`,
    '',
    '💰 *RESUMEN EJECUTIVO*',
    `• Ingresos Totales: ${formatReportMoney(totalIncome)}`,
    `• Ticket Promedio: ${formatReportMoney(ticketPromedio)}`,
    `• Gastos Operativos (OPEX): ${formatReportMoney(totalOpex)}`,
    `• Mermas (Kardex): ${formatReportMoney(totalMermas)}`,
    `${profitEmoji} *Utilidad Neta (Aprox):* ${formatReportMoney(netProfit)}`,
  ];

  if (report.notes) {
    lines.push('', `📝 *Notas:* ${report.notes}`);
  }

  if (shareUrl) {
    lines.push(
      '',
      '🔗 *Ver Reporte Completo / Descargar PDF (Carta):*',
      shareUrl
    );
  }

  const encoded = encodeURIComponent(lines.join('\n'));
  const cleanDigits = String(targetPhone || '').replace(/\D/g, '');
  if (cleanDigits.length >= 10) {
    const mxPhone = cleanDigits.length === 10 ? `52${cleanDigits}` : cleanDigits;
    return `https://api.whatsapp.com/send?phone=${mxPhone}&text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
};

const buildCircularLogoDataUrl = (src, borderHex = '#78350F') =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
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
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

const applyCurrencyFormatToColumns = (ws, colIndices = []) => {
  if (!ws || !ws['!ref']) return;
  const range = XLSX.utils.decode_range(ws['!ref']);
  for (let R = range.s.r + 1; R <= range.e.r; R++) {
    colIndices.forEach((C) => {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[cellRef];
      if (cell && typeof cell.v === 'number') {
        cell.t = 'n';
        cell.z = '$#,##0.00';
      }
    });
  }
};

const createAlignedParser = (rightCols = [], centerCols = [], customHandler = null) => (hookData) => {
  const colIdx = hookData.column.index;
  if (rightCols.includes(colIdx)) {
    hookData.cell.styles.halign = 'right';
  } else if (centerCols.includes(colIdx)) {
    hookData.cell.styles.halign = 'center';
  }
  if (typeof customHandler === 'function') {
    customHandler(hookData);
  }
};

const buildPdfHeadStyle = (fillColor, lineColor = [255, 255, 255]) => ({
  fillColor,
  textColor: [255, 255, 255],
  fontStyle: 'bold',
  fontSize: 8.5,
  cellPadding: { top: 2.8, right: 3.5, bottom: 2.8, left: 3.5 },
  lineColor,
  lineWidth: 0.2,
});

const BASE_PDF_TABLE_STYLES = {
  theme: 'grid',
  styles: {
    fontSize: 8.5,
    cellPadding: { top: 2.5, right: 3.5, bottom: 2.5, left: 3.5 },
    lineColor: [226, 232, 240],
    lineWidth: 0.25,
    textColor: PDF_TEXT.main,
    valign: 'middle',
    overflow: 'linebreak',
  },
  alternateRowStyles: {
    fillColor: [248, 250, 252],
  },
};

/**
 * Exporta a Excel (.xlsx) tanto el reporte en vivo como un reporte guardado del historial.
 */
export const exportReportToExcel = ({
  title = 'Reporte de Inteligencia de Negocios',
  periodLabel,
  emittedLabel,
  fileName,
  notes = '',
  snapshot,
}) => {
  if (!snapshot?.kpis) return;

  const wb = XLSX.utils.book_new();
  const getAutoWidths = (dataArray, headers = []) => {
    const colWidths = headers.map((h) => h.length);
    dataArray.forEach((row) => {
      Object.values(row).forEach((cell, i) => {
        const cellLength = cell !== null && cell !== undefined ? cell.toString().length : 0;
        if (cellLength > (colWidths[i] || 0)) {
          colWidths[i] = cellLength;
        }
      });
    });
    return colWidths.map((w) => ({ wch: Math.max(12, w + 5) }));
  };

  const kpis = snapshot.kpis || {};
  const td = snapshot.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };
  const dailySales = Array.isArray(snapshot.dailySales) ? snapshot.dailySales : [];
  const dailyTotals = snapshot.dailyTotals || { cafeteria: 0, pasteleria: 0, global: 0 };
  const paymentMethods = Array.isArray(snapshot.paymentMethods) ? snapshot.paymentMethods : [];
  const productSales = Array.isArray(snapshot.productSales) ? snapshot.productSales : [];
  const pasteleriaSales = Array.isArray(snapshot.pasteleriaSales) ? snapshot.pasteleriaSales : [];
  const pasteleriaByType = Array.isArray(snapshot.pasteleriaByType) ? snapshot.pasteleriaByType : [];
  const expenseTransactions = Array.isArray(snapshot.expenseTransactions) ? snapshot.expenseTransactions : [];

  // 1. HOJA DE RESUMEN
  const resumenData = [
    ['Reporte', title],
    ['Rango de Fechas', periodLabel],
    ['Emitido el', emittedLabel || formatMexicoReportDateTime(new Date())],
    ...(notes ? [['Notas', notes]] : []),
    [],
    ['Métrica', 'Monto ($)'],
    ['Ingresos Totales (Neto Real)', Number(kpis.totalIncome || 0)],
    ['Ticket Promedio', Number(kpis.ticketPromedio || 0)],
  ];

  if (Number(td.total) > 0) {
    resumenData.push([`Descuentos por Ticket Aplicados (${td.count})`, -Number(td.total)]);
  }

  resumenData.push(
    ['Gastos Operativos (OPEX)', Number(kpis.totalOpex || 0)],
    ['Mermas (Kardex)', Number(kpis.totalMermas || 0)],
    ['Utilidad Neta Aprox', Number(kpis.netProfit || 0)]
  );

  const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
  wsResumen['!cols'] = getAutoWidths(resumenData);
  applyCurrencyFormatToColumns(wsResumen, [1]);
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen KPIs');

  // 2. HOJA DE INGRESOS DIARIOS
  const diariosData = dailySales.map((d) => ({
    Fecha: d.name,
    'Cafetería ($)': Number(d.Cafetería || 0),
    'Pastelería ($)': Number(d.Pastelería || 0),
    'Total del Día ($)': Number(d.Total || 0),
  }));
  diariosData.push({
    Fecha: 'TOTAL PERIODO',
    'Cafetería ($)': Number(dailyTotals.cafeteria || 0),
    'Pastelería ($)': Number(dailyTotals.pasteleria || 0),
    'Total del Día ($)': Number(dailyTotals.global || 0),
  });
  const wsDiario = XLSX.utils.json_to_sheet(diariosData);
  if (diariosData.length > 0) {
    wsDiario['!cols'] = getAutoWidths(diariosData, Object.keys(diariosData[0]));
    applyCurrencyFormatToColumns(wsDiario, [1, 2, 3]);
  }
  XLSX.utils.book_append_sheet(wb, wsDiario, 'Ingresos Diarios');

  // 3. HOJA DE MÉTODOS DE PAGO
  const pagosData = paymentMethods.map((p) => ({
    'Método de Pago': p.name,
    'Ingreso ($)': Number(p.value || 0),
  }));
  const wsPagos = XLSX.utils.json_to_sheet(pagosData);
  if (pagosData.length > 0) {
    wsPagos['!cols'] = getAutoWidths(pagosData, Object.keys(pagosData[0]));
    applyCurrencyFormatToColumns(wsPagos, [1]);
  }
  XLSX.utils.book_append_sheet(wb, wsPagos, 'Métodos de Pago');

  // 4. RENDIMIENTO CAFETERÍA
  const productosData = productSales.map((p) => ({
    Producto: p.name,
    Departamento: p.departamento,
    'Cantidad Vendida': Number(p.cantidad || 0),
    'Ingreso Bruto ($)': Number(p.ingreso || 0),
  }));

  if (Number(td.total) > 0) {
    productosData.push(
      { Producto: '', Departamento: '', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': '' },
      { Producto: 'Venta Bruta del Periodo (Menú POS)', Departamento: 'RESUMEN', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': Number(td.posGrossTotal || 0) },
      { Producto: `Descuentos por Ticket (${td.count})`, Departamento: 'PROMO', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': -Number(td.total || 0) },
      { Producto: 'Ingreso Neto Real (Menú POS)', Departamento: 'TOTAL NETO', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': Number(td.posNetTotal || 0) }
    );
  }

  const wsProductos = XLSX.utils.json_to_sheet(productosData);
  if (productosData.length > 0) {
    wsProductos['!cols'] = getAutoWidths(productosData, Object.keys(productosData[0]));
    applyCurrencyFormatToColumns(wsProductos, [3]);
  }
  XLSX.utils.book_append_sheet(wb, wsProductos, 'Rendimiento Cafetería');

  // 5. RENDIMIENTO PASTELERÍA
  const pasteleriaData = pasteleriaSales.map((p) => ({
    Categoría: p.name,
    Departamento: p.departamento,
    'Cantidad Entregada': Number(p.cantidad || 0),
    'Ingreso Bruto ($)': Number(p.ingreso || 0),
  }));

  if (pasteleriaByType.length > 0) {
    pasteleriaData.push({ Categoría: '', Departamento: '', 'Cantidad Entregada': '', 'Ingreso Bruto ($)': '' });
    pasteleriaByType.forEach((t) => {
      pasteleriaData.push({
        Categoría: t.tipo,
        Departamento: 'ORIGEN',
        'Cantidad Entregada': Number(t.cantidad || 0),
        'Ingreso Bruto ($)': Number(t.ingreso || 0),
      });
    });
  }

  const wsPasteleria = XLSX.utils.json_to_sheet(pasteleriaData);
  if (pasteleriaData.length > 0) {
    wsPasteleria['!cols'] = getAutoWidths(pasteleriaData, Object.keys(pasteleriaData[0]));
    applyCurrencyFormatToColumns(wsPasteleria, [3]);
  }
  XLSX.utils.book_append_sheet(wb, wsPasteleria, 'Rendimiento Pastelería');

  // 6. GASTOS OPERATIVOS DETALLADOS
  if (expenseTransactions.length > 0) {
    const gastosData = expenseTransactions.map((g) => {
      const safeName = g.category ? String(g.category).toUpperCase() : 'NONE';
      return {
        Fecha: g.date,
        Categoría: OPEX_TRANSLATIONS[safeName] || g.category,
        'Concepto / Descripción': g.description,
        'Monto ($)': Number(g.amount || 0),
      };
    });

    const totalOpexSum = expenseTransactions.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
    gastosData.push({
      Fecha: 'TOTAL GASTOS',
      Categoría: '',
      'Concepto / Descripción': '',
      'Monto ($)': totalOpexSum,
    });

    const wsGastos = XLSX.utils.json_to_sheet(gastosData);
    wsGastos['!cols'] = getAutoWidths(gastosData, Object.keys(gastosData[0]));
    applyCurrencyFormatToColumns(wsGastos, [3]);
    XLSX.utils.book_append_sheet(wb, wsGastos, 'Gastos Operativos');
  }

  XLSX.writeFile(wb, fileName || 'Reporte_LyA.xlsx');
};

/**
 * Exporta a PDF Carta (100% vectorial multicolor con identidad LyA) tanto el panel en vivo como un reporte guardado.
 */
export const exportReportToPDF = async ({
  title = 'Reporte de Inteligencia de Negocios',
  periodLabel,
  emittedLabel,
  fileName,
  notes = '',
  productFilter = 'ALL',
  snapshot,
}) => {
  if (!snapshot?.kpis) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;

  const kpis = snapshot.kpis || {};
  const td = snapshot.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };
  const dailySales = Array.isArray(snapshot.dailySales) ? snapshot.dailySales : [];
  const dailyTotals = snapshot.dailyTotals || { cafeteria: 0, pasteleria: 0, global: 0 };
  const paymentMethods = Array.isArray(snapshot.paymentMethods) ? snapshot.paymentMethods : [];
  const productSales = Array.isArray(snapshot.productSales) ? snapshot.productSales : [];
  const pasteleriaSales = Array.isArray(snapshot.pasteleriaSales) ? snapshot.pasteleriaSales : [];
  const pasteleriaByType = Array.isArray(snapshot.pasteleriaByType) ? snapshot.pasteleriaByType : [];
  const expenseTransactions = Array.isArray(snapshot.expenseTransactions) ? snapshot.expenseTransactions : [];

  const circularLogo = await buildCircularLogoDataUrl(logoLya, '#78350F');
  const emitidoTexto = emittedLabel || formatMexicoReportDateTime(new Date());

  // ENCABEZADO VISUAL LYA
  doc.setFillColor(250, 246, 240);
  doc.setDrawColor(222, 198, 167);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, 11, pageW - marginX * 2, 24, 3.5, 3.5, 'FD');

  if (circularLogo) {
    doc.addImage(circularLogo, 'PNG', marginX + 4, 14, 18, 18);
  }

  const headerTextX = marginX + (circularLogo ? 26 : 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(120, 53, 15);
  doc.text('LYA PASTELERÍA & CAFETERÍA', headerTextX, 18.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(title.length > 36 ? 13 : 15);
  doc.setTextColor(62, 39, 35);
  doc.text(title, headerTextX, 25);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(109, 59, 26);
  doc.text(`Periodo: ${periodLabel}`, headerTextX, 30.8);

  doc.setFontSize(7.8);
  doc.setTextColor(120, 113, 108);
  doc.text(`Emitido: ${emitidoTexto}`, pageW - marginX - 4, 30.8, { align: 'right' });

  const ensureSpace = (currentY, needed = 34) => {
    if (currentY + needed > pageH - 18) {
      doc.addPage('letter', 'portrait');
      return 18;
    }
    return currentY;
  };

  const drawSectionTitle = (secTitle, yPos) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(45, 24, 16);
    doc.text(secTitle, marginX, yPos);
    return yPos + 3.5;
  };

  let cursorY = 42;

  if (notes) {
    autoTable(doc, {
      ...BASE_PDF_TABLE_STYLES,
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Notas del Cierre']],
      body: [[notes]],
      headStyles: buildPdfHeadStyle([74, 43, 41], [130, 96, 93]),
    });
    cursorY = doc.lastAutoTable.finalY + 8;
  }

  // --- TABLA 1: KPIs FINANCIEROS ---
  cursorY = drawSectionTitle('Resumen Financiero del Periodo', cursorY);

  const kpiMeta = [
    { label: 'Ingresos Totales (Neto Real)', val: formatReportMoney(kpis.totalIncome), kind: 'income' },
    { label: 'Ticket Promedio', val: formatReportMoney(kpis.ticketPromedio), kind: 'neutral' },
  ];

  if (Number(td.total) > 0) {
    kpiMeta.push({
      label: `Descuentos por Ticket Aplicados (${td.count})`,
      val: formatReportMoney(-td.total),
      kind: 'expense',
    });
  }

  kpiMeta.push(
    { label: 'Gastos Operativos (OPEX)', val: formatReportMoney(kpis.totalOpex), kind: 'expense' },
    { label: 'Mermas de Inventario (Kardex)', val: formatReportMoney(kpis.totalMermas), kind: 'expense' },
    {
      label: 'Utilidad Neta (Aprox)',
      val: formatReportMoney(kpis.netProfit),
      kind: Number(kpis.netProfit || 0) >= 0 ? 'profit_pos' : 'profit_neg',
    }
  );

  autoTable(doc, {
    ...BASE_PDF_TABLE_STYLES,
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Métrica Financiera', 'Monto ($)']],
    body: kpiMeta.map((row) => [row.label, row.val]),
    headStyles: buildPdfHeadStyle([120, 53, 15], [160, 100, 62]),
    columnStyles: {
      0: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.strong },
      1: { cellWidth: 48, fontStyle: 'bold', textColor: PDF_TEXT.strong },
    },
    didParseCell: createAlignedParser([1], [], (hookData) => {
      if (hookData.section !== 'body') return;
      const rowKind = kpiMeta[hookData.row.index]?.kind;

      if (rowKind === 'income' && hookData.column.index === 1) {
        hookData.cell.styles.textColor = PDF_TEXT.emerald;
      } else if (rowKind === 'expense' && hookData.column.index === 1) {
        hookData.cell.styles.textColor = PDF_TEXT.red;
      } else if (rowKind === 'profit_pos') {
        hookData.cell.styles.fillColor = [240, 253, 244];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = PDF_TEXT.emerald;
      } else if (rowKind === 'profit_neg') {
        hookData.cell.styles.fillColor = [254, 242, 242];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = PDF_TEXT.red;
      }
    }),
  });

  cursorY = doc.lastAutoTable.finalY + 9;

  // --- TABLA 2: INGRESOS DIARIOS ---
  if (dailySales.length > 0) {
    cursorY = ensureSpace(cursorY, 36);
    cursorY = drawSectionTitle('Desglose Diario de Ingresos', cursorY);

    autoTable(doc, {
      ...BASE_PDF_TABLE_STYLES,
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Fecha', 'Cafetería ($)', 'Pastelería ($)', 'Total del Día ($)']],
      body: dailySales.map((d) => [
        d.name,
        formatReportMoney(d.Cafetería),
        formatReportMoney(d.Pastelería),
        formatReportMoney(d.Total),
      ]),
      foot: [[
        'TOTAL PERIODO',
        formatReportMoney(dailyTotals.cafeteria),
        formatReportMoney(dailyTotals.pasteleria),
        formatReportMoney(dailyTotals.global),
      ]],
      headStyles: buildPdfHeadStyle([16, 185, 129], [110, 231, 183]),
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: PDF_TEXT.strong,
        fontStyle: 'bold',
        fontSize: 8.5,
        lineColor: [203, 213, 225],
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: 44, fontStyle: 'bold', textColor: PDF_TEXT.strong },
        1: { cellWidth: 48 },
        2: { cellWidth: 48 },
        3: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.emerald },
      },
      showFoot: 'lastPage',
      didParseCell: createAlignedParser([1, 2, 3], [], (hookData) => {
        if (hookData.section === 'foot' && hookData.column.index === 3) {
          hookData.cell.styles.textColor = PDF_TEXT.emerald;
        }
      }),
    });

    cursorY = doc.lastAutoTable.finalY + 9;
  }

  // --- TABLA 3: MÉTODOS DE PAGO ---
  if (paymentMethods.length > 0) {
    cursorY = ensureSpace(cursorY, 32);
    cursorY = drawSectionTitle('Ingresos por Método de Pago', cursorY);

    autoTable(doc, {
      ...BASE_PDF_TABLE_STYLES,
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Método de Pago', 'Total Recaudado ($)']],
      body: paymentMethods.map((p) => [p.name, formatReportMoney(p.value)]),
      headStyles: buildPdfHeadStyle([59, 130, 246], [147, 197, 253]),
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.strong },
        1: { cellWidth: 52, fontStyle: 'bold', textColor: PDF_TEXT.blue },
      },
      didParseCell: createAlignedParser([1]),
    });

    cursorY = doc.lastAutoTable.finalY + 9;
  }

  // --- TABLA 4: PRODUCTOS CAFETERÍA ---
  if (productSales.length > 0) {
    cursorY = ensureSpace(cursorY, 38);
    const tituloTabla =
      productFilter === 'SOLD'
        ? 'Cafetería: Productos Vendidos'
        : productFilter === 'ALL'
          ? 'Cafetería: Catálogo Completo'
          : `Cafetería: Top ${productFilter} Más Vendidos`;

    cursorY = drawSectionTitle(tituloTabla, cursorY);

    autoTable(doc, {
      ...BASE_PDF_TABLE_STYLES,
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Producto', 'Depto', 'Unidades', 'Ingreso Bruto ($)']],
      body: productSales.map((p) => [
        p.name,
        p.departamento,
        String(p.cantidad),
        formatReportMoney(p.ingreso),
      ]),
      headStyles: buildPdfHeadStyle([74, 43, 41], [130, 96, 93]),
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.strong },
        1: { cellWidth: 40, textColor: PDF_TEXT.muted },
        2: { cellWidth: 24, fontStyle: 'bold', textColor: PDF_TEXT.strong },
        3: { cellWidth: 36, fontStyle: 'bold', textColor: PDF_TEXT.emerald },
      },
      didParseCell: createAlignedParser([2, 3], [1]),
    });
    cursorY = doc.lastAutoTable.finalY + 6.5;

    if (Number(td.total) > 0) {
      cursorY = ensureSpace(cursorY, 30);
      autoTable(doc, {
        ...BASE_PDF_TABLE_STYLES,
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Conciliación Menú POS (Periodo Completo)', 'Monto ($)']],
        body: [
          ['Venta Bruta de Productos', formatReportMoney(td.posGrossTotal)],
          [`Descuentos por Ticket (${td.count})`, formatReportMoney(-td.total)],
          ['Ingreso Neto Real (Menú POS)', formatReportMoney(td.posNetTotal)],
        ],
        headStyles: buildPdfHeadStyle([244, 63, 94], [253, 164, 175]),
        columnStyles: {
          0: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.strong },
          1: { cellWidth: 48, fontStyle: 'bold', textColor: PDF_TEXT.strong },
        },
        didParseCell: createAlignedParser([1], [], (hookData) => {
          if (hookData.section !== 'body') return;
          if (hookData.row.index === 1 && hookData.column.index === 1) {
            hookData.cell.styles.textColor = PDF_TEXT.red;
          }
          if (hookData.row.index === 2) {
            hookData.cell.styles.fillColor = [240, 253, 244];
            hookData.cell.styles.fontStyle = 'bold';
            hookData.cell.styles.textColor = PDF_TEXT.emerald;
          }
        }),
      });
      cursorY = doc.lastAutoTable.finalY + 9;
    } else {
      cursorY += 2.5;
    }
  }

  // --- TABLA 5: PRODUCTOS PASTELERÍA (+ ENCARGOS VS VITRINA) ---
  if (pasteleriaSales.length > 0) {
    cursorY = ensureSpace(cursorY, 38);
    const tituloPasteleria =
      productFilter === 'SOLD'
        ? 'Pastelería: Entregados'
        : productFilter === 'ALL'
          ? 'Pastelería: Histórico Entregados'
          : `Pastelería: Top ${productFilter} Entregados`;

    cursorY = drawSectionTitle(tituloPasteleria, cursorY);

    autoTable(doc, {
      ...BASE_PDF_TABLE_STYLES,
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Categoría', 'Depto', 'Entregados', 'Ingreso ($)']],
      body: pasteleriaSales.map((p) => [
        p.name,
        p.departamento,
        String(p.cantidad),
        formatReportMoney(p.ingreso),
      ]),
      headStyles: buildPdfHeadStyle([139, 92, 246], [196, 181, 253]),
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.strong },
        1: { cellWidth: 46, textColor: PDF_TEXT.muted },
        2: { cellWidth: 26, fontStyle: 'bold', textColor: PDF_TEXT.strong },
        3: { cellWidth: 36, fontStyle: 'bold', textColor: PDF_TEXT.emerald },
      },
      didParseCell: createAlignedParser([2, 3], [1]),
    });
    cursorY = doc.lastAutoTable.finalY + 6.5;

    if (pasteleriaByType.length > 0) {
      cursorY = ensureSpace(cursorY, 26);
      autoTable(doc, {
        ...BASE_PDF_TABLE_STYLES,
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Pastelería por Origen (Entregados)', 'Piezas', 'Ingreso ($)']],
        body: pasteleriaByType.map((t) => [
          t.tipo,
          String(t.cantidad),
          formatReportMoney(t.ingreso),
        ]),
        headStyles: buildPdfHeadStyle([217, 119, 6], [252, 211, 77]),
        columnStyles: {
          0: { cellWidth: 'auto', fontStyle: 'bold', textColor: PDF_TEXT.strong },
          1: { cellWidth: 26, fontStyle: 'bold', textColor: PDF_TEXT.strong },
          2: { cellWidth: 40, fontStyle: 'bold', textColor: PDF_TEXT.amber },
        },
        didParseCell: createAlignedParser([1, 2]),
      });
      cursorY = doc.lastAutoTable.finalY + 9;
    } else {
      cursorY += 2.5;
    }
  }

  // --- TABLA 6: GASTOS OPERATIVOS DETALLADOS ---
  if (expenseTransactions.length > 0) {
    cursorY = ensureSpace(cursorY, 38);
    cursorY = drawSectionTitle('Desglose de Gastos Operativos (OPEX)', cursorY);

    const totalOpexSum = expenseTransactions.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);

    autoTable(doc, {
      ...BASE_PDF_TABLE_STYLES,
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Fecha', 'Categoría', 'Concepto / Descripción', 'Monto ($)']],
      body: expenseTransactions.map((g) => {
        const safeName = g.category ? String(g.category).toUpperCase() : 'NONE';
        return [
          g.date,
          OPEX_TRANSLATIONS[safeName] || g.category,
          g.description,
          formatReportMoney(g.amount),
        ];
      }),
      foot: [['TOTAL GASTOS', '', '', formatReportMoney(totalOpexSum)]],
      headStyles: buildPdfHeadStyle([239, 68, 68], [252, 165, 165]),
      footStyles: {
        fillColor: [254, 226, 226],
        textColor: PDF_TEXT.red,
        fontStyle: 'bold',
        fontSize: 8.5,
        lineColor: [252, 165, 165],
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: 28, fontStyle: 'bold', textColor: PDF_TEXT.strong },
        1: { cellWidth: 42, fontStyle: 'bold', textColor: PDF_TEXT.main },
        2: { cellWidth: 'auto' },
        3: { cellWidth: 32, fontStyle: 'bold', textColor: PDF_TEXT.red },
      },
      showFoot: 'lastPage',
      didParseCell: createAlignedParser([3]),
    });
  }

  // PIE DE PÁGINA MINIMALISTA
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageH - 12.5, pageW - marginX, pageH - 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_TEXT.muted);
    doc.text('Lya Pastelería & Cafetería · Reporte Confidencial', marginX, pageH - 7.8);
    doc.text(`Página ${i} de ${totalPages}`, pageW - marginX, pageH - 7.8, { align: 'right' });
  }

  doc.save(fileName || 'Reporte_LyA.pdf');
};