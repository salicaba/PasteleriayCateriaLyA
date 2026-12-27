// frontend/src/modules/reports/controllers/useReportsController.js
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../../../api/client';
import { socket } from '../../../api/socket';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import toast from 'react-hot-toast';
import {
  exportReportToPDF,
  exportReportToExcel,
  formatMexicoReportDateTime,
} from '../utils/reportExports';

const getMexicoCityNow = () =>
  new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));

export const useReportsController = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const [dateRange, setDateRange] = useState(() => {
    const now = getMexicoCityNow();
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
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
          _t: Date.now(),
        },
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
      'connect',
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

    rawIncomeTransactions.forEach((t) => {
      const dateObj = new Date(t.date + 'T00:00:00');
      const dateFormatted = format(dateObj, 'dd MMM yyyy', { locale: es });

      if (!dailyMap[t.date]) {
        dailyMap[t.date] = { dateRaw: t.date, name: dateFormatted, Cafetería: 0, Pastelería: 0, Total: 0 };
      }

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
      {
        name: 'Cafetería',
        value: rawIncomeTransactions
          .filter((t) => t.source === 'CAFETERIA')
          .reduce((acc, curr) => acc + (parseFloat(curr.total) || 0), 0),
      },
      {
        name: 'Pastelería',
        value: rawIncomeTransactions
          .filter((t) => t.source === 'PASTELERIA')
          .reduce((acc, curr) => acc + (parseFloat(curr.total) || 0), 0),
      },
    ];

    const opexData = rawOpexTransactions.map((t) => ({
      name: t.expenseCategory,
      value: parseFloat(t.total) || 0,
    }));

    const expenseTransactions = rawExpenseTransactions.map((t) => {
      const dateObj = new Date(t.createdAt);
      return {
        id: t.id,
        folio: t.folio || 'N/A',
        category: t.expenseCategory,
        description: t.description || 'Sin descripción',
        amount: parseFloat(t.amount || 0),
        date: isNaN(dateObj) ? '' : format(dateObj, 'dd MMM yyyy', { locale: es }),
      };
    });

    const paymentMethods = rawPaymentMethods.map((t) => ({
      name: t.metodo,
      value: parseFloat(t.total) || 0,
    }));

    const totalIncome = incomeSource.reduce((acc, curr) => acc + curr.value, 0);
    const totalOpex = opexData.reduce((acc, curr) => acc + curr.value, 0);
    const totalMermas = Math.abs(parseFloat(data.inventoryStats?.totalMermas || 0));
    const netProfit = totalIncome - totalOpex - totalMermas;

    const totalOrders = data.totalTransactions > 0 ? data.totalTransactions : 1;
    const ticketPromedio = totalIncome / totalOrders;

    const posGrossTotal = rawProductSales.reduce((acc, curr) => acc + (parseFloat(curr.ingreso) || 0), 0);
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
      profit: calculateTrend(netProfit, prevNetProfit),
    };

    return {
      dailySales,
      dailyTotals: { cafeteria: sumCafeteria, pasteleria: sumPasteleria, global: sumGlobal },
      incomeSource,
      opexData,
      expenseTransactions,
      paymentMethods,
      productSales: rawProductSales,
      pasteleriaSales: rawPasteleriaSales,
      pasteleriaByType: Array.isArray(data.pasteleriaByType) ? data.pasteleriaByType : [],
      ticketDiscounts: {
        total: ticketDiscountsTotal,
        count: ticketDiscountsCount,
        posGrossTotal,
        posNetTotal,
      },
      kpis: { totalIncome, totalOpex, totalMermas, netProfit, ticketPromedio },
      trends,
    };
  }, [data]);

  const processedProducts = useMemo(() => {
    if (!chartData.productSales) return [];
    let list = [...chartData.productSales];
    list.sort((a, b) => b.cantidad - a.cantidad);

    if (productFilter === 'SOLD') {
      list = list.filter((p) => p.cantidad > 0);
    } else if (productFilter !== 'ALL') {
      list = list.slice(0, parseInt(productFilter, 10));
    }
    return list;
  }, [chartData.productSales, productFilter]);

  const processedPasteleriaProducts = useMemo(() => {
    if (!chartData.pasteleriaSales) return [];
    let list = [...chartData.pasteleriaSales];
    list.sort((a, b) => b.cantidad - a.cantidad);

    if (productFilter === 'SOLD') {
      list = list.filter((p) => p.cantidad > 0);
    } else if (productFilter !== 'ALL') {
      list = list.slice(0, parseInt(productFilter, 10));
    }
    return list;
  }, [chartData.pasteleriaSales, productFilter]);

  const periodLabel = useMemo(() => {
    if (!dateRange.start || !dateRange.end || isNaN(dateRange.start) || isNaN(dateRange.end)) {
      return '';
    }
    return `${format(dateRange.start, 'dd MMM yyyy', { locale: es })} al ${format(dateRange.end, 'dd MMM yyyy', { locale: es })}`;
  }, [dateRange]);

  const suggestedArchiveTitle = useMemo(() => {
    if (!dateRange.start || !dateRange.end || isNaN(dateRange.start) || isNaN(dateRange.end)) {
      return 'Cierre Financiero';
    }
    if (isFullMonth && dateRange.start.getMonth() === dateRange.end.getMonth()) {
      const monthName = format(dateRange.start, 'MMMM yyyy', { locale: es });
      return `Cierre ${monthName.charAt(0).toUpperCase() + monthName.slice(1)}`;
    }
    return `Cierre ${format(dateRange.start, 'dd MMM', { locale: es })} - ${format(dateRange.end, 'dd MMM yyyy', { locale: es })}`;
  }, [dateRange, isFullMonth]);

  const buildCurrentSnapshot = useCallback(
    () => ({
      kpis: chartData.kpis,
      ticketDiscounts: chartData.ticketDiscounts,
      dailySales: chartData.dailySales || [],
      dailyTotals: chartData.dailyTotals || { cafeteria: 0, pasteleria: 0, global: 0 },
      paymentMethods: chartData.paymentMethods || [],
      productSales: processedProducts,
      pasteleriaSales: processedPasteleriaProducts,
      pasteleriaByType: chartData.pasteleriaByType || [],
      expenseTransactions: chartData.expenseTransactions || [],
    }),
    [chartData, processedProducts, processedPasteleriaProducts]
  );

  const exportToExcel = () => {
    if (isExportingExcel || !chartData.kpis || !dateRange.start || !dateRange.end) return;
    setIsExportingExcel(true);
    try {
      const fileStart = format(dateRange.start, 'dd-MMM', { locale: es });
      const fileEnd = format(dateRange.end, 'dd-MMM-yyyy', { locale: es });

      exportReportToExcel({
        title: 'Reporte de Inteligencia de Negocios',
        periodLabel,
        emittedLabel: formatMexicoReportDateTime(new Date()),
        fileName: `Reporte_LyA_${fileStart}__al__${fileEnd}.xlsx`,
        snapshot: buildCurrentSnapshot(),
      });
      toast.success('Reporte Excel exportado correctamente');
    } catch (err) {
      console.error(err);
      toast.error('Ocurrió un error al exportar a Excel');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const exportToPDF = async () => {
    if (isExportingPdf || !chartData.kpis || !dateRange.start || !dateRange.end) return;
    setIsExportingPdf(true);
    try {
      const fileStart = format(dateRange.start, 'dd-MMM', { locale: es });
      const fileEnd = format(dateRange.end, 'dd-MMM-yyyy', { locale: es });

      await exportReportToPDF({
        title: 'Reporte de Inteligencia de Negocios',
        periodLabel,
        emittedLabel: formatMexicoReportDateTime(new Date()),
        fileName: `Reporte_LyA_${fileStart}__al__${fileEnd}.pdf`,
        productFilter,
        snapshot: buildCurrentSnapshot(),
      });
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
    periodLabel,
    suggestedArchiveTitle,
    buildCurrentSnapshot,
    exportToExcel,
    exportToPDF,
    isExportingPdf,
    isExportingExcel,
    productFilter,
    setProductFilter,
    isFullMonth,
  };
};