// frontend/src/modules/reports/controllers/useReportsController.js
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../../../api/client';
import { socket } from '../../../api/socket';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import logoLya from '../../../assets/logo.jpeg';

const getMexicoCityNow = () =>
  new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));

const OPEX_TRANSLATIONS = {
  PAYROLL: 'Nómina / Sueldos',
  UTILITIES: 'Servicios (Luz, Agua, Gas)',
  MAINTENANCE: 'Mantenimiento',
  SUPPLIES: 'Artículos de Limpieza',
  MARKETING: 'Publicidad',
  OTHER: 'Otros Gastos',
  REFUND: 'Reembolsos / Devoluciones',
  NONE: 'Sin Categoría',
};

const formatMoney = (val) => {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-$${abs}` : `$${abs}`;
};

const buildCircularLogoDataUrl = (src, borderHex = '#78350F') =>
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

// Alinea igual encabezado, filas y pie de tabla para que nunca se crucen visualmente las columnas
const createAlignedParser = (rightCols = [], centerCols = []) => (hookData) => {
  const colIdx = hookData.column.index;
  if (rightCols.includes(colIdx)) {
    hookData.cell.styles.halign = 'right';
  } else if (centerCols.includes(colIdx)) {
    hookData.cell.styles.halign = 'center';
  }
};

const BASE_PDF_TABLE_STYLES = {
  theme: 'grid',
  styles: {
    fontSize: 9,
    cellPadding: { top: 2.6, right: 3.2, bottom: 2.6, left: 3.2 },
    lineColor: [226, 232, 240],
    lineWidth: 0.22,
    textColor: [51, 65, 85],
    valign: 'middle',
  },
  alternateRowStyles: {
    fillColor: [248, 250, 252],
  },
};

export const useReportsController = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // SEGURO DE FECHAS: Desde el día 1 a las 00:00:00 hasta el último día a las 23:59:59 (Hora México)
  const [dateRange, setDateRange] = useState(() => {
    const now = getMexicoCityNow();
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    };
  });
  
  const [productFilter, setProductFilter] = useState('5');

  const syncTimerRef = useRef(null);
  const requestSeqRef = useRef(0);

  const isFullMonth = useMemo(() => {
    const start = dateRange.start;
    const end = dateRange.end;
    if (!start || !end || isNaN(start) || isNaN(end)) return false;
    const isFirstDay = start.getDate() === 1;
    const lastDayOfEndMonth = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
    const isLastDay = end.getDate() === lastDayOfEndMonth;
    return isFirstDay && isLastDay;
  }, [dateRange]);

  const fetchReports = useCallback(async (silent = false) => {
    if (!dateRange.start || !dateRange.end || isNaN(dateRange.start) || isNaN(dateRange.end)) {
      return; 
    }

    const currentSeq = ++requestSeqRef.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const response = await api.get('/reports/dashboard', {
        params: {
          startDate: format(dateRange.start, 'yyyy-MM-dd'),
          endDate: format(dateRange.end, 'yyyy-MM-dd'),
          _t: Date.now()
        }
      });

      if (currentSeq !== requestSeqRef.current) return;

      if (response.data?.success && response.data?.data) {
        const incoming = response.data.data;
        setError(null);
        setData((prev) =>
          JSON.stringify(prev) === JSON.stringify(incoming) ? prev : incoming
        );
      } else {
        const msg = response.data?.message || 'Respuesta inválida del servidor de reportes';
        setError(msg);
        if (!silent) toast.error(msg);
      }
    } catch (err) {
      if (currentSeq !== requestSeqRef.current) return;
      console.error('Error cargando reportes:', err);
      const msg =
        err?.response?.data?.message ||
        (err?.code === 'ECONNABORTED'
          ? 'El servidor tardó demasiado en responder. Intenta de nuevo.'
          : 'No se pudo conectar con el servidor de reportes.');
      setError(msg);
      if (!silent) {
        toast.error(msg);
      }
    } finally {
      if (currentSeq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [dateRange]);

  useEffect(() => {
    fetchReports(false);
  }, [fetchReports]);

  // SINCRONIZACIÓN EN TIEMPO REAL
  useEffect(() => {
    const scheduleSilentRefresh = () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        fetchReports(true);
      }, 250);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) scheduleSilentRefresh();
    };

    const events = [
      'pos:update',
      'orderPaid',
      'orderCancelled',
      'orderItemCancelled',
      'pasteleria:updated',
      'cash:updated',
      'inventory:updated',
      'stock:update',
      'menu:update',
      'menu:updated',
      'connect'
    ];

    events.forEach((evt) => socket.on(evt, scheduleSilentRefresh));
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      events.forEach((evt) => socket.off(evt, scheduleSilentRefresh));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchReports]);

  const chartData = useMemo(() => {
    if (!data) return {};

    const dailyMap = {};
    let sumCafeteria = 0;
    let sumPasteleria = 0;
    let sumGlobal = 0;

    const rawIncomeTransactions = Array.isArray(data.incomeTransactions) ? data.incomeTransactions : [];
    const rawOpexTransactions = Array.isArray(data.opexTransactions) ? data.opexTransactions : [];
    const rawExpenseTransactions = Array.isArray(data.expenseTransactions) ? data.expenseTransactions : [];
    const rawPaymentMethods = Array.isArray(data.paymentMethods) ? data.paymentMethods : [];
    const rawProductSales = Array.isArray(data.productSales) ? data.productSales : [];
    const rawPasteleriaSales = Array.isArray(data.pasteleriaSales) ? data.pasteleriaSales : [];

    rawIncomeTransactions.forEach(t => {
      const dateObj = new Date(t.date + 'T00:00:00'); 
      const dateFormatted = format(dateObj, 'dd MMM yyyy', { locale: es });
      
      if (!dailyMap[t.date]) dailyMap[t.date] = { dateRaw: t.date, name: dateFormatted, Cafetería: 0, Pastelería: 0, Total: 0 };
      
      const val = parseFloat(t.total) || 0;
      if (t.source === 'CAFETERIA') {
        dailyMap[t.date].Cafetería += val;
        sumCafeteria += val;
      }
      if (t.source === 'PASTELERIA') {
        dailyMap[t.date].Pastelería += val;
        sumPasteleria += val;
      }
      dailyMap[t.date].Total += val;
      sumGlobal += val;
    });

    const dailySales = Object.values(dailyMap).sort((a, b) => a.dateRaw.localeCompare(b.dateRaw));

    const incomeSource = [
      { name: 'Cafetería', value: rawIncomeTransactions.filter(t => t.source === 'CAFETERIA').reduce((acc, curr) => acc + (parseFloat(curr.total) || 0), 0) },
      { name: 'Pastelería', value: rawIncomeTransactions.filter(t => t.source === 'PASTELERIA').reduce((acc, curr) => acc + (parseFloat(curr.total) || 0), 0) }
    ];

    const opexData = rawOpexTransactions.map(t => ({
      name: t.expenseCategory,
      value: parseFloat(t.total) || 0
    }));

    const expenseTransactions = rawExpenseTransactions.map(t => {
      const dateObj = new Date(t.createdAt);
      return {
        id: t.id,
        folio: t.folio || 'N/A',
        category: t.expenseCategory,
        description: t.description || 'Sin descripción',
        amount: parseFloat(t.amount || 0),
        date: isNaN(dateObj) ? '' : format(dateObj, 'dd MMM yyyy', { locale: es })
      };
    });

    const paymentMethods = rawPaymentMethods.map(t => ({
      name: t.metodo,
      value: parseFloat(t.total) || 0
    }));

    const totalIncome = incomeSource.reduce((acc, curr) => acc + curr.value, 0);
    const totalOpex = opexData.reduce((acc, curr) => acc + curr.value, 0);
    const totalMermas = Math.abs(parseFloat(data.inventoryStats?.totalMermas || 0)); 
    const netProfit = totalIncome - totalOpex - totalMermas;

    const totalOrders = data.totalTransactions > 0 ? data.totalTransactions : 1;
    const ticketPromedio = totalIncome / totalOrders;

    const posGrossTotal = rawProductSales.reduce(
      (acc, curr) => acc + (parseFloat(curr.ingreso) || 0),
      0
    );
    const ticketDiscountsTotal = parseFloat(data.ticketDiscounts?.total || 0);
    const ticketDiscountsCount = parseInt(data.ticketDiscounts?.count || 0, 10);
    const posNetTotal = Math.max(0, posGrossTotal - ticketDiscountsTotal);

    const prevIncome = parseFloat(data.previousKpis?.totalIncome || 0);
    const prevOpex = parseFloat(data.previousKpis?.totalOpex || 0);
    const prevMermas = parseFloat(data.previousKpis?.totalMermas || 0);
    const prevNetProfit = prevIncome - prevOpex - prevMermas;

    const calculateTrend = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous) * 100;
    };

    const trends = {
      income: calculateTrend(totalIncome, prevIncome),
      opex: calculateTrend(totalOpex, prevOpex),
      mermas: calculateTrend(totalMermas, prevMermas),
      profit: calculateTrend(netProfit, prevNetProfit)
    };

    return {
      dailySales, 
      dailyTotals: { cafeteria: sumCafeteria, pasteleria: sumPasteleria, global: sumGlobal },
      incomeSource, opexData, expenseTransactions, paymentMethods, 
      productSales: rawProductSales,
      pasteleriaSales: rawPasteleriaSales,
      pasteleriaByType: Array.isArray(data.pasteleriaByType) ? data.pasteleriaByType : [],
      ticketDiscounts: {
        total: ticketDiscountsTotal,
        count: ticketDiscountsCount,
        posGrossTotal,
        posNetTotal
      },
      kpis: { totalIncome, totalOpex, totalMermas, netProfit, ticketPromedio },
      trends
    };
  }, [data]);

  const processedProducts = useMemo(() => {
    if (!chartData.productSales) return [];
    let list = [...chartData.productSales];
    list.sort((a, b) => b.cantidad - a.cantidad);

    if (productFilter === 'SOLD') {
      list = list.filter(p => p.cantidad > 0);
    } else if (productFilter !== 'ALL') {
      list = list.slice(0, parseInt(productFilter));
    }
    return list;
  }, [chartData.productSales, productFilter]);

  const processedPasteleriaProducts = useMemo(() => {
    if (!chartData.pasteleriaSales) return [];
    let list = [...chartData.pasteleriaSales];
    list.sort((a, b) => b.cantidad - a.cantidad);

    if (productFilter === 'SOLD') {
      list = list.filter(p => p.cantidad > 0);
    } else if (productFilter !== 'ALL') {
      list = list.slice(0, parseInt(productFilter));
    }
    return list;
  }, [chartData.pasteleriaSales, productFilter]);

  // ==========================================
  // 📊 EXPORTAR EXCEL (.XLSX) CON FORMATO MONEDA Y ESPAÑOL
  // ==========================================
  const exportToExcel = () => {
    if (isExportingExcel || !chartData.kpis || !dateRange.start || !dateRange.end) return;
    setIsExportingExcel(true);
    try {
      const wb = XLSX.utils.book_new();

      const getAutoWidths = (dataArray, headers = []) => {
        const colWidths = headers.map(h => h.length);
        dataArray.forEach(row => {
          Object.values(row).forEach((cell, i) => {
            const cellLength = cell !== null && cell !== undefined ? cell.toString().length : 0;
            if (cellLength > (colWidths[i] || 0)) {
              colWidths[i] = cellLength;
            }
          });
        });
        return colWidths.map(w => ({ wch: Math.max(12, w + 5) }));
      };

      const td = chartData.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };
      const rangoTexto = `${format(dateRange.start, 'dd MMM yyyy', { locale: es })} al ${format(dateRange.end, 'dd MMM yyyy', { locale: es })}`;

      // 1. HOJA DE RESUMEN
      const resumenData = [
        ['Rango de Fechas', rangoTexto],
        ['Emitido el', format(getMexicoCityNow(), "dd MMM yyyy 'a las' hh:mm a", { locale: es })],
        [],
        ['Métrica', 'Monto ($)'],
        ['Ingresos Totales (Neto Real)', chartData.kpis.totalIncome],
        ['Ticket Promedio', chartData.kpis.ticketPromedio],
      ];

      if (td.total > 0) {
        resumenData.push([`Descuentos por Ticket Aplicados (${td.count})`, -td.total]);
      }

      resumenData.push(
        ['Gastos Operativos (OPEX)', chartData.kpis.totalOpex],
        ['Mermas (Kardex)', chartData.kpis.totalMermas],
        ['Utilidad Neta Aprox', chartData.kpis.netProfit]
      );

      const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
      wsResumen['!cols'] = getAutoWidths(resumenData);
      applyCurrencyFormatToColumns(wsResumen, [1]);
      XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen KPIs');

      // 2. HOJA DE INGRESOS DIARIOS
      const diariosData = chartData.dailySales.map(d => ({
        'Fecha': d.name,
        'Cafetería ($)': d.Cafetería,
        'Pastelería ($)': d.Pastelería,
        'Total del Día ($)': d.Total
      }));
      diariosData.push({
        'Fecha': 'TOTAL PERIODO',
        'Cafetería ($)': chartData.dailyTotals.cafeteria,
        'Pastelería ($)': chartData.dailyTotals.pasteleria,
        'Total del Día ($)': chartData.dailyTotals.global
      });
      const wsDiario = XLSX.utils.json_to_sheet(diariosData);
      if (diariosData.length > 0) {
        wsDiario['!cols'] = getAutoWidths(diariosData, Object.keys(diariosData[0]));
        applyCurrencyFormatToColumns(wsDiario, [1, 2, 3]);
      }
      XLSX.utils.book_append_sheet(wb, wsDiario, 'Ingresos Diarios');

      // 3. HOJA DE MÉTODOS DE PAGO
      const pagosData = chartData.paymentMethods.map(p => ({
        'Método de Pago': p.name,
        'Ingreso ($)': p.value
      }));
      const wsPagos = XLSX.utils.json_to_sheet(pagosData);
      if (pagosData.length > 0) {
        wsPagos['!cols'] = getAutoWidths(pagosData, Object.keys(pagosData[0]));
        applyCurrencyFormatToColumns(wsPagos, [1]);
      }
      XLSX.utils.book_append_sheet(wb, wsPagos, 'Métodos de Pago');

      // 4. RENDIMIENTO CAFETERÍA
      const productosData = processedProducts.map(p => ({
        Producto: p.name,
        Departamento: p.departamento,
        'Cantidad Vendida': p.cantidad,
        'Ingreso Bruto ($)': p.ingreso
      }));

      if (td.total > 0) {
        productosData.push(
          { Producto: '', Departamento: '', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': '' },
          { Producto: 'Venta Bruta del Periodo (Menú POS)', Departamento: 'RESUMEN', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': td.posGrossTotal },
          { Producto: `Descuentos por Ticket (${td.count})`, Departamento: 'PROMO', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': -td.total },
          { Producto: 'Ingreso Neto Real (Menú POS)', Departamento: 'TOTAL NETO', 'Cantidad Vendida': '', 'Ingreso Bruto ($)': td.posNetTotal }
        );
      }

      const wsProductos = XLSX.utils.json_to_sheet(productosData);
      if (productosData.length > 0) {
        wsProductos['!cols'] = getAutoWidths(productosData, Object.keys(productosData[0]));
        applyCurrencyFormatToColumns(wsProductos, [3]);
      }
      XLSX.utils.book_append_sheet(wb, wsProductos, 'Rendimiento Cafetería');

      // 5. RENDIMIENTO PASTELERÍA (+ Encargos vs Vitrina)
      const pasteleriaData = processedPasteleriaProducts.map(p => ({
        Categoría: p.name,
        Departamento: p.departamento,
        'Cantidad Entregada': p.cantidad,
        'Ingreso Bruto ($)': p.ingreso
      }));

      if (chartData.pasteleriaByType?.length > 0) {
        pasteleriaData.push({ Categoría: '', Departamento: '', 'Cantidad Entregada': '', 'Ingreso Bruto ($)': '' });
        chartData.pasteleriaByType.forEach((t) => {
          pasteleriaData.push({
            Categoría: t.tipo,
            Departamento: 'ORIGEN',
            'Cantidad Entregada': t.cantidad,
            'Ingreso Bruto ($)': t.ingreso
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
      if ((chartData.expenseTransactions || []).length > 0) {
        const gastosData = chartData.expenseTransactions.map(g => {
          const safeName = g.category ? g.category.toUpperCase() : 'NONE';
          return {
            'Fecha': g.date,
            'Categoría': OPEX_TRANSLATIONS[safeName] || g.category,
            'Concepto / Descripción': g.description,
            'Monto ($)': g.amount
          };
        });

        const totalOpexSum = chartData.expenseTransactions.reduce((acc, curr) => acc + curr.amount, 0);
        gastosData.push({
          'Fecha': 'TOTAL GASTOS',
          'Categoría': '',
          'Concepto / Descripción': '',
          'Monto ($)': totalOpexSum
        });

        const wsGastos = XLSX.utils.json_to_sheet(gastosData);
        wsGastos['!cols'] = getAutoWidths(gastosData, Object.keys(gastosData[0]));
        applyCurrencyFormatToColumns(wsGastos, [3]);
        XLSX.utils.book_append_sheet(wb, wsGastos, 'Gastos Operativos');
      }

      const fileStart = format(dateRange.start, 'dd-MMM', { locale: es });
      const fileEnd = format(dateRange.end, 'dd-MMM-yyyy', { locale: es });
      XLSX.writeFile(wb, `Reporte_LyA_${fileStart}__al__${fileEnd}.xlsx`);
      toast.success('Reporte Excel exportado correctamente');
    } catch (err) {
      console.error(err);
      toast.error('Ocurrió un error al exportar a Excel');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // ==========================================
  // 📄 EXPORTAR PDF (HOJA CARTA + IDENTIDAD LYA + COLUMNAS ALINEADAS)
  // ==========================================
  const exportToPDF = async () => {
    if (isExportingPdf || !chartData.kpis || !dateRange.start || !dateRange.end) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter',
      });

      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const marginX = 14;
      const td = chartData.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };

      const circularLogo = await buildCircularLogoDataUrl(logoLya, '#78350F');
      const periodoTexto = `${format(dateRange.start, 'dd MMM yyyy', { locale: es })} al ${format(dateRange.end, 'dd MMM yyyy', { locale: es })}`;
      const emitidoTexto = format(getMexicoCityNow(), "dd MMM yyyy · hh:mm a", { locale: es });

      // ENCABEZADO VISUAL LYA
      doc.setFillColor(250, 246, 240);
      doc.setDrawColor(222, 198, 167);
      doc.setLineWidth(0.35);
      doc.roundedRect(marginX, 11, pageW - marginX * 2, 24, 3, 3, 'FD');

      if (circularLogo) {
        doc.addImage(circularLogo, 'PNG', marginX + 4, 14, 18, 18);
      }

      const headerTextX = marginX + (circularLogo ? 26 : 5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(120, 53, 15);
      doc.text('LYA PASTELERÍA & CAFETERÍA', headerTextX, 18.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(62, 39, 35);
      doc.text('Reporte de Inteligencia de Negocios', headerTextX, 25);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(109, 59, 26);
      doc.text(`Periodo: ${periodoTexto}`, headerTextX, 30.8);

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

      const drawSectionTitle = (title, yPos) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11.5);
        doc.setTextColor(74, 43, 41);
        doc.text(title, marginX, yPos);
        return yPos + 3.5;
      };

      let cursorY = 42;

      // --- TABLA 1: KPIs FINANCIEROS ---
      cursorY = drawSectionTitle('Resumen Financiero del Periodo', cursorY);

      const kpiBody = [
        ['Ingresos Totales (Neto Real)', formatMoney(chartData.kpis.totalIncome)],
        ['Ticket Promedio', formatMoney(chartData.kpis.ticketPromedio)],
      ];

      if (td.total > 0) {
        kpiBody.push([`Descuentos por Ticket Aplicados (${td.count})`, formatMoney(-td.total)]);
      }

      kpiBody.push(
        ['Gastos Operativos (OPEX)', formatMoney(chartData.kpis.totalOpex)],
        ['Mermas de Inventario (Kardex)', formatMoney(chartData.kpis.totalMermas)],
        ['Utilidad Neta (Aprox)', formatMoney(chartData.kpis.netProfit)]
      );

      autoTable(doc, {
        ...BASE_PDF_TABLE_STYLES,
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Métrica Financiera', 'Monto ($)']],
        body: kpiBody,
        headStyles: { fillColor: [120, 53, 15], textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { cellWidth: 48, fontStyle: 'bold' },
        },
        didParseCell: createAlignedParser([1]),
      });

      cursorY = doc.lastAutoTable.finalY + 10;

      // --- TABLA 2: INGRESOS DIARIOS ---
      if (chartData.dailySales.length > 0) {
        cursorY = ensureSpace(cursorY, 36);
        cursorY = drawSectionTitle('Desglose Diario de Ingresos', cursorY);

        const dailyBody = chartData.dailySales.map(d => [
          d.name,
          formatMoney(d.Cafetería),
          formatMoney(d.Pastelería),
          formatMoney(d.Total),
        ]);

        autoTable(doc, {
          ...BASE_PDF_TABLE_STYLES,
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['Fecha', 'Cafetería', 'Pastelería', 'Total del Día']],
          body: dailyBody,
          foot: [[
            'TOTAL PERIODO',
            formatMoney(chartData.dailyTotals.cafeteria),
            formatMoney(chartData.dailyTotals.pasteleria),
            formatMoney(chartData.dailyTotals.global),
          ]],
          headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255], fontStyle: 'bold' },
          footStyles: { fillColor: [241, 230, 214], textColor: [62, 39, 35], fontStyle: 'bold' },
          columnStyles: {
            0: { cellWidth: 44 },
            1: { cellWidth: 48 },
            2: { cellWidth: 48 },
            3: { cellWidth: 'auto', fontStyle: 'bold' },
          },
          showFoot: 'lastPage',
          didParseCell: createAlignedParser([1, 2, 3]),
        });

        cursorY = doc.lastAutoTable.finalY + 10;
      }

      // --- TABLA 3: MÉTODOS DE PAGO ---
      if (chartData.paymentMethods.length > 0) {
        cursorY = ensureSpace(cursorY, 32);
        cursorY = drawSectionTitle('Ingresos por Método de Pago', cursorY);

        autoTable(doc, {
          ...BASE_PDF_TABLE_STYLES,
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['Método de Pago', 'Total Recaudado']],
          body: chartData.paymentMethods.map(p => [p.name, formatMoney(p.value)]),
          headStyles: { fillColor: [59, 130, 246], textColor: [255, 255, 255], fontStyle: 'bold' },
          columnStyles: {
            0: { cellWidth: 'auto' },
            1: { cellWidth: 52, fontStyle: 'bold' },
          },
          didParseCell: createAlignedParser([1]),
        });

        cursorY = doc.lastAutoTable.finalY + 10;
      }

      // --- TABLA 4: PRODUCTOS CAFETERÍA ---
      if (processedProducts.length > 0) {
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
          head: [['Producto', 'Depto', 'Unidades', 'Ingreso Bruto']],
          body: processedProducts.map(p => [
            p.name,
            p.departamento,
            p.cantidad,
            formatMoney(p.ingreso),
          ]),
          headStyles: { fillColor: [74, 43, 41], textColor: [255, 255, 255], fontStyle: 'bold' },
          columnStyles: {
            0: { cellWidth: 'auto' },
            1: { cellWidth: 40 },
            2: { cellWidth: 24 },
            3: { cellWidth: 36, fontStyle: 'bold' },
          },
          didParseCell: createAlignedParser([2, 3], [1]),
        });
        cursorY = doc.lastAutoTable.finalY + 7;

        if (td.total > 0) {
          cursorY = ensureSpace(cursorY, 30);
          autoTable(doc, {
            ...BASE_PDF_TABLE_STYLES,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Conciliación Menú POS (Periodo Completo)', 'Monto']],
            body: [
              ['Venta Bruta de Productos', formatMoney(td.posGrossTotal)],
              [`Descuentos por Ticket (${td.count})`, formatMoney(-td.total)],
              ['Ingreso Neto Real (Menú POS)', formatMoney(td.posNetTotal)],
            ],
            headStyles: { fillColor: [244, 63, 94], textColor: [255, 255, 255], fontStyle: 'bold' },
            columnStyles: {
              0: { cellWidth: 'auto' },
              1: { cellWidth: 48, fontStyle: 'bold' },
            },
            didParseCell: createAlignedParser([1]),
          });
          cursorY = doc.lastAutoTable.finalY + 10;
        } else {
          cursorY += 3;
        }
      }

      // --- TABLA 5: PRODUCTOS PASTELERÍA (+ ENCARGOS VS VITRINA) ---
      if (processedPasteleriaProducts.length > 0) {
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
          head: [['Categoría', 'Depto', 'Entregados', 'Ingreso']],
          body: processedPasteleriaProducts.map(p => [
            p.name,
            p.departamento,
            p.cantidad,
            formatMoney(p.ingreso),
          ]),
          headStyles: { fillColor: [139, 92, 246], textColor: [255, 255, 255], fontStyle: 'bold' },
          columnStyles: {
            0: { cellWidth: 'auto' },
            1: { cellWidth: 46 },
            2: { cellWidth: 26 },
            3: { cellWidth: 36, fontStyle: 'bold' },
          },
          didParseCell: createAlignedParser([2, 3], [1]),
        });
        cursorY = doc.lastAutoTable.finalY + 7;

        if (chartData.pasteleriaByType?.length > 0) {
          cursorY = ensureSpace(cursorY, 26);
          autoTable(doc, {
            ...BASE_PDF_TABLE_STYLES,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Pastelería por Origen (Entregados)', 'Piezas', 'Ingreso']],
            body: chartData.pasteleriaByType.map(t => [
              t.tipo,
              t.cantidad,
              formatMoney(t.ingreso),
            ]),
            headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontStyle: 'bold' },
            columnStyles: {
              0: { cellWidth: 'auto' },
              1: { cellWidth: 26 },
              2: { cellWidth: 40, fontStyle: 'bold' },
            },
            didParseCell: createAlignedParser([1, 2]),
          });
          cursorY = doc.lastAutoTable.finalY + 10;
        } else {
          cursorY += 3;
        }
      }

      // --- TABLA 6: GASTOS OPERATIVOS DETALLADOS ---
      if ((chartData.expenseTransactions || []).length > 0) {
        cursorY = ensureSpace(cursorY, 38);
        cursorY = drawSectionTitle('Desglose de Gastos Operativos (OPEX)', cursorY);

        const totalOpexSum = chartData.expenseTransactions.reduce((acc, curr) => acc + curr.amount, 0);

        autoTable(doc, {
          ...BASE_PDF_TABLE_STYLES,
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['Fecha', 'Categoría', 'Concepto / Descripción', 'Monto']],
          body: chartData.expenseTransactions.map(g => {
            const safeName = g.category ? g.category.toUpperCase() : 'NONE';
            return [
              g.date,
              OPEX_TRANSLATIONS[safeName] || g.category,
              g.description,
              formatMoney(g.amount),
            ];
          }),
          foot: [['TOTAL GASTOS', '', '', formatMoney(totalOpexSum)]],
          headStyles: { fillColor: [239, 68, 68], textColor: [255, 255, 255], fontStyle: 'bold' },
          footStyles: { fillColor: [254, 226, 226], textColor: [153, 27, 27], fontStyle: 'bold' },
          columnStyles: {
            0: { cellWidth: 28 },
            1: { cellWidth: 42 },
            2: { cellWidth: 'auto' },
            3: { cellWidth: 32, fontStyle: 'bold' },
          },
          showFoot: 'lastPage',
          didParseCell: createAlignedParser([3]),
        });
      }

      // PIE DE PÁGINA CON NUMERACIÓN
      const totalPages = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.2);
        doc.line(marginX, pageH - 12, pageW - marginX, pageH - 12);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(130, 130, 130);
        doc.text('Lya Pastelería & Cafetería · Reporte Confidencial', marginX, pageH - 7.5);
        doc.text(`Página ${i} de ${totalPages}`, pageW - marginX, pageH - 7.5, { align: 'right' });
      }

      const fileStart = format(dateRange.start, 'dd-MMM', { locale: es });
      const fileEnd = format(dateRange.end, 'dd-MMM-yyyy', { locale: es });
      doc.save(`Reporte_LyA_${fileStart}__al__${fileEnd}.pdf`);
      toast.success('Reporte PDF exportado correctamente');
    } catch (err) {
      console.error(err);
      toast.error('Ocurrió un error al exportar a PDF');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return {
    loading,
    error,
    retry: () => fetchReports(false),
    dateRange,
    setDateRange,
    chartData,
    exportToExcel,
    exportToPDF,
    isExportingPdf,
    isExportingExcel,
    productFilter, 
    setProductFilter,
    isFullMonth
  };
};