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

const getMexicoCityNow = () =>
  new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));

export const useReportsController = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  
  // 🔥 SEGURO DE FECHAS: Desde el día 1 a las 00:00:00 hasta el último día a las 23:59:59 (Hora México)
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

  // 🔥 DETECCIÓN AUTOMÁTICA DE PERIODOS COMPLETOS (Mensual, Trimestral, Anual)
  const isFullMonth = useMemo(() => {
    const start = dateRange.start;
    const end = dateRange.end;
    
    // 🔥 FIX: Escudo anti-nulos cuando se escoge "Personalizado"
    if (!start || !end || isNaN(start) || isNaN(end)) return false;
    
    const isFirstDay = start.getDate() === 1;
    const lastDayOfEndMonth = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
    const isLastDay = end.getDate() === lastDayOfEndMonth;
    
    return isFirstDay && isLastDay;
  }, [dateRange]);

  const fetchReports = useCallback(async (silent = false) => {
    // 🔥 FIX: No intentar consultar la base de datos si las fechas están vacías
    if (!dateRange.start || !dateRange.end || isNaN(dateRange.start) || isNaN(dateRange.end)) {
      return; 
    }

    const currentSeq = ++requestSeqRef.current;
    if (!silent) setLoading(true);

    try {
      const response = await api.get('/reports/dashboard', {
        params: {
          startDate: format(dateRange.start, 'yyyy-MM-dd'),
          endDate: format(dateRange.end, 'yyyy-MM-dd'),
          _t: Date.now()
        }
      });

      // Ignoramos respuestas viejas si ya se disparó una consulta más reciente
      if (currentSeq !== requestSeqRef.current) return;

      if (response.data.success) {
        const incoming = response.data.data;
        setData((prev) =>
          JSON.stringify(prev) === JSON.stringify(incoming) ? prev : incoming
        );
      }
    } catch (error) {
      if (currentSeq !== requestSeqRef.current) return;
      console.error("Error cargando reportes:", error);
      if (!silent) {
        toast.error('Error al cargar la información financiera');
      }
    } finally {
      if (!silent && currentSeq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [dateRange]);

  useEffect(() => {
    fetchReports(false);
  }, [fetchReports]);

  // 🔥 SINCRONIZACIÓN TOTAL EN TIEMPO REAL (Ventas, Abonos, Entregas, Gastos, Mermas, Arqueos y Menú)
  useEffect(() => {
    const scheduleSilentRefresh = () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        fetchReports(true);
      }, 180);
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

    // 🔥 AGRUPACIÓN DE INGRESOS DIARIOS
    data.incomeTransactions.forEach(t => {
      const dateObj = new Date(t.date + 'T00:00:00'); 
      const dateFormatted = format(dateObj, 'dd MMM yyyy', { locale: es });
      
      if (!dailyMap[t.date]) dailyMap[t.date] = { dateRaw: t.date, name: dateFormatted, Cafetería: 0, Pastelería: 0, Total: 0 };
      
      const val = parseFloat(t.total);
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
      { name: 'Cafetería', value: data.incomeTransactions.filter(t => t.source === 'CAFETERIA').reduce((acc, curr) => acc + parseFloat(curr.total), 0) },
      { name: 'Pastelería', value: data.incomeTransactions.filter(t => t.source === 'PASTELERIA').reduce((acc, curr) => acc + parseFloat(curr.total), 0) }
    ];

    const opexData = data.opexTransactions.map(t => ({
      name: t.expenseCategory,
      value: parseFloat(t.total)
    }));

    // 🔥 MAPEO DE GASTOS DETALLADOS PARA EL EXCEL (CON CONCEPTO/DESCRIPCIÓN)
    const expenseTransactions = (data.expenseTransactions || []).map(t => {
      const dateObj = new Date(t.createdAt);
      return {
        id: t.id,
        folio: t.folio || 'N/A',
        category: t.expenseCategory,
        description: t.description || 'Sin descripción',
        amount: parseFloat(t.amount || 0),
        date: format(dateObj, 'dd MMM yyyy', { locale: es })
      };
    });

    const paymentMethods = data.paymentMethods.map(t => ({
      name: t.metodo,
      value: parseFloat(t.total)
    }));

    const totalIncome = incomeSource.reduce((acc, curr) => acc + curr.value, 0);
    const totalOpex = opexData.reduce((acc, curr) => acc + curr.value, 0);
    const totalMermas = Math.abs(parseFloat(data.inventoryStats.totalMermas || 0)); 
    const netProfit = totalIncome - totalOpex - totalMermas;

    const totalOrders = data.totalTransactions > 0 ? data.totalTransactions : 1;
    const ticketPromedio = totalIncome / totalOrders;

    // 🔥 CONCILIACIÓN DE DESCUENTOS GLOBALES POR TICKET (Menú POS)
    const posGrossTotal = (data.productSales || []).reduce(
      (acc, curr) => acc + parseFloat(curr.ingreso || 0),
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
      productSales: data.productSales,
      pasteleriaSales: data.pasteleriaSales,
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

  const exportToExcel = () => {
    if (!chartData.kpis || !dateRange.start || !dateRange.end) return;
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
        return colWidths.map(w => ({ wch: w + 5 }));
      };

      const td = chartData.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };

      // 1. HOJA DE RESUMEN
      const resumenData = [
        ['Rango de Fechas', `${format(dateRange.start, 'dd MMM yyyy')} al ${format(dateRange.end, 'dd MMM yyyy')}`],
        [],
        ['Métrica', 'Monto ($)'],
        ['Ingresos Totales (Neto Real)', chartData.kpis.totalIncome],
        ['Ticket Promedio', chartData.kpis.ticketPromedio]
      ];

      if (td.total > 0) {
        resumenData.push([`Descuentos por Ticket Aplicados (${td.count})`, -td.total]);
      }

      if (isFullMonth) {
        resumenData.push(
          ['Gastos Operativos (OPEX)', chartData.kpis.totalOpex],
          ['Mermas (Kardex)', chartData.kpis.totalMermas],
          ['Utilidad Neta Aprox', chartData.kpis.netProfit]
        );
      }
      
      const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
      wsResumen['!cols'] = getAutoWidths(resumenData);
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
      if (diariosData.length > 0) wsDiario['!cols'] = getAutoWidths(diariosData, Object.keys(diariosData[0]));
      XLSX.utils.book_append_sheet(wb, wsDiario, 'Ingresos Diarios');

      // 3. HOJA DE MÉTODOS DE PAGO
      const pagosData = chartData.paymentMethods.map(p => ({
        'Método de Pago': p.name,
        'Ingreso ($)': p.value
      }));
      const wsPagos = XLSX.utils.json_to_sheet(pagosData);
      if (pagosData.length > 0) wsPagos['!cols'] = getAutoWidths(pagosData, Object.keys(pagosData[0]));
      XLSX.utils.book_append_sheet(wb, wsPagos, 'Métodos de Pago');

      // 4. RENDIMIENTO DE PRODUCTOS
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
      if (productosData.length > 0) wsProductos['!cols'] = getAutoWidths(productosData, Object.keys(productosData[0]));
      XLSX.utils.book_append_sheet(wb, wsProductos, 'Rendimiento Cafetería');

      const pasteleriaData = processedPasteleriaProducts.map(p => ({
        Categoría: p.name,
        Departamento: p.departamento,
        'Cantidad Entregada': p.cantidad,
        'Ingreso Bruto ($)': p.ingreso
      }));
      const wsPasteleria = XLSX.utils.json_to_sheet(pasteleriaData);
      if (pasteleriaData.length > 0) wsPasteleria['!cols'] = getAutoWidths(pasteleriaData, Object.keys(pasteleriaData[0]));
      XLSX.utils.book_append_sheet(wb, wsPasteleria, 'Rendimiento Pastelería');

      // 5. GASTOS OPERATIVOS DETALLADOS (Sin Folio, con Fecha, Categoría, Descripción y Monto)
      if (isFullMonth) {
        const OPEX_TRANSLATIONS = {
          'PAYROLL': 'Nómina / Sueldos',
          'UTILITIES': 'Servicios (Luz, Agua, Gas)',
          'MAINTENANCE': 'Mantenimiento',
          'SUPPLIES': 'Artículos de Limpieza',
          'MARKETING': 'Publicidad',
          'OTHER': 'Otros Gastos',
          'REFUND': 'Reembolsos / Devoluciones',
          'NONE': 'Sin Categoría'
        };

        const gastosData = (chartData.expenseTransactions || []).map(g => {
          const safeName = g.category ? g.category.toUpperCase() : 'NONE';
          return {
            'Fecha': g.date,
            'Categoría': OPEX_TRANSLATIONS[safeName] || g.category,
            'Concepto / Descripción': g.description,
            'Monto ($)': g.amount
          };
        });

        const totalOpexSum = (chartData.expenseTransactions || []).reduce((acc, curr) => acc + curr.amount, 0);
        gastosData.push({
          'Fecha': 'TOTAL GASTOS',
          'Categoría': '',
          'Concepto / Descripción': '',
          'Monto ($)': totalOpexSum
        });

        const wsGastos = XLSX.utils.json_to_sheet(gastosData);
        if (gastosData.length > 0) wsGastos['!cols'] = getAutoWidths(gastosData, Object.keys(gastosData[0]));
        XLSX.utils.book_append_sheet(wb, wsGastos, 'Gastos Operativos');
      }

      XLSX.writeFile(wb, `Reporte_LyA_${format(dateRange.start, 'dd-MMM')}__al__${format(dateRange.end, 'dd-MMM-yyyy')}.xlsx`);
      toast.success('Reporte Excel exportado correctamente');
    } catch (error) {
      console.error(error);
      toast.error('Ocurrió un error al exportar a Excel');
    }
  };

  const exportToPDF = () => {
    if (!chartData.kpis || !dateRange.start || !dateRange.end) return;
    try {
      const doc = new jsPDF();
      const td = chartData.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };
      
      doc.setFontSize(18);
      doc.setTextColor(74, 43, 41);
      doc.text('Inteligencia de Negocios - LyA', 14, 22);
      
      doc.setFontSize(11);
      doc.setTextColor(100);
      doc.text(`Periodo evaluado: ${format(dateRange.start, 'dd MMM yyyy', {locale: es})} al ${format(dateRange.end, 'dd MMM yyyy', {locale: es})}`, 14, 30);

      // --- TABLA 1: KPIs FINANCIEROS ---
      const kpiBody = [
        ['Ingresos Totales (Neto Real)', `$${chartData.kpis.totalIncome.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`],
        ['Ticket Promedio', `$${chartData.kpis.ticketPromedio.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`]
      ];

      if (td.total > 0) {
        kpiBody.push([
          `Descuentos por Ticket Aplicados (${td.count})`,
          `-$${td.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
        ]);
      }

      if (isFullMonth) {
        kpiBody.push(
          ['Gastos Operativos (OPEX)', `$${chartData.kpis.totalOpex.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`],
          ['Mermas de Inventario', `$${chartData.kpis.totalMermas.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`],
          ['Utilidad Neta (Aprox)', `$${chartData.kpis.netProfit.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`]
        );
      }

      autoTable(doc, {
        startY: 40,
        head: [['Métrica Financiera', 'Monto ($)']],
        body: kpiBody,
        theme: 'grid',
        headStyles: { fillColor: [249, 115, 22] } 
      });

      let finalY = doc.lastAutoTable.finalY + 15;

      // --- TABLA 2: INGRESOS DIARIOS ---
      doc.setFontSize(14);
      doc.setTextColor(74, 43, 41);
      doc.text('Desglose Diario de Ingresos', 14, finalY);

      const dailyBody = chartData.dailySales.map(d => [
        d.name, 
        `$${d.Cafetería.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        `$${d.Pastelería.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        `$${d.Total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
      ]);

      dailyBody.push([
        'TOTAL PERIODO', 
        `$${chartData.dailyTotals.cafeteria.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        `$${chartData.dailyTotals.pasteleria.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        `$${chartData.dailyTotals.global.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
      ]);

      autoTable(doc, {
        startY: finalY + 5,
        head: [['Fecha', 'Cafetería', 'Pastelería', 'Total del Día']],
        body: dailyBody,
        theme: 'striped',
        headStyles: { fillColor: [16, 185, 129] },
        footStyles: { fillColor: [200, 200, 200], textColor: [0,0,0], fontStyle: 'bold' },
        showFoot: 'lastPage'
      });

      finalY = doc.lastAutoTable.finalY + 15;

      // --- TABLA 3: MÉTODOS DE PAGO ---
      if (finalY > 250) { doc.addPage(); finalY = 20; }
      doc.setFontSize(14);
      doc.setTextColor(74, 43, 41);
      doc.text('Ingresos por Método de Pago', 14, finalY);

      autoTable(doc, {
        startY: finalY + 5,
        head: [['Método de Pago', 'Total Recaudado']],
        body: chartData.paymentMethods.map(p => [
          p.name, `$${p.value.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
        ]),
        theme: 'striped',
        headStyles: { fillColor: [59, 130, 246] }
      });

      finalY = doc.lastAutoTable.finalY + 15;

      // --- TABLA 4: PRODUCTOS CAFETERÍA ---
      if (processedProducts.length > 0) {
        if (finalY > 240) { doc.addPage(); finalY = 20; }
        doc.setFontSize(14);
        doc.setTextColor(74, 43, 41);
        
        const tituloTabla = productFilter === 'SOLD' ? 'Cafetería: Productos Vendidos' : 
                            productFilter === 'ALL' ? 'Cafetería: Catálogo Completo' : 
                            `Cafetería: Top ${productFilter} Vendidos`;

        doc.text(tituloTabla, 14, finalY);
        
        autoTable(doc, {
          startY: finalY + 5,
          head: [['Producto', 'Depto', 'Unidades', 'Ingreso Bruto']],
          body: processedProducts.map(p => [
            p.name, 
            p.departamento, 
            p.cantidad, 
            `$${p.ingreso.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
          ]),
          theme: 'striped',
          headStyles: { fillColor: [74, 43, 41] } 
        });
        finalY = doc.lastAutoTable.finalY + 8;

        // Conciliación de descuentos globales por ticket en PDF
        if (td.total > 0) {
          if (finalY > 255) { doc.addPage(); finalY = 20; }
          autoTable(doc, {
            startY: finalY,
            head: [['Conciliación Menú POS (Periodo Completo)', 'Monto']],
            body: [
              ['Venta Bruta de Productos', `$${td.posGrossTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`],
              [`Descuentos por Ticket (${td.count})`, `-$${td.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`],
              ['Ingreso Neto Real (Menú POS)', `$${td.posNetTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`]
            ],
            theme: 'grid',
            headStyles: { fillColor: [244, 63, 94] },
            styles: { fontSize: 9 }
          });
          finalY = doc.lastAutoTable.finalY + 15;
        } else {
          finalY += 7;
        }
      }

      // --- TABLA 5: PRODUCTOS PASTELERÍA ---
      if (processedPasteleriaProducts.length > 0) {
        if (finalY > 240) { doc.addPage(); finalY = 20; }
        doc.setFontSize(14);
        doc.setTextColor(74, 43, 41);
        
        const tituloPasteleria = productFilter === 'SOLD' ? 'Pastelería: Entregados' : 
                            productFilter === 'ALL' ? 'Pastelería: Histórico' : 
                            `Pastelería: Top ${productFilter} Entregados`;

        doc.text(tituloPasteleria, 14, finalY);
        
        autoTable(doc, {
          startY: finalY + 5,
          head: [['Categoría', 'Depto', 'Entregados', 'Ingreso']],
          body: processedPasteleriaProducts.map(p => [
            p.name, 
            p.departamento, 
            p.cantidad, 
            `$${p.ingreso.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
          ]),
          theme: 'striped',
          headStyles: { fillColor: [139, 92, 246] } 
        });
      }

      doc.save(`Reporte_LyA_${format(dateRange.start, 'dd-MMM')}__al__${format(dateRange.end, 'dd-MMM-yyyy')}.pdf`);
      toast.success('Reporte PDF exportado correctamente');
    } catch (error) {
      console.error(error);
      toast.error('Ocurrió un error al exportar a PDF');
    }
  };

  return {
    loading,
    dateRange,
    setDateRange,
    chartData,
    exportToExcel,
    exportToPDF,
    productFilter, 
    setProductFilter,
    isFullMonth
  };
};