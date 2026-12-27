// frontend/src/modules/reports/controllers/useSavedReportsController.js
import { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import api from '../../../api/client';
import { socket } from '../../../api/socket';
import {
  exportReportToPDF,
  exportReportToExcel,
  formatMexicoReportDateTime,
} from '../utils/reportExports';

const sanitizeFileSlug = (text = '') =>
  String(text || 'Reporte')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Reporte';

export const useSavedReportsController = () => {
  const [savedReports, setSavedReports] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [selectedReport, setSelectedReport] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [exportingPdfId, setExportingPdfId] = useState(null);
  const [exportingExcelId, setExportingExcelId] = useState(null);
  const [sendingEmailId, setSendingEmailId] = useState(null);
  const [deletingReportId, setDeletingReportId] = useState(null);
  const [ownerWhatsapp, setOwnerWhatsapp] = useState('');

  const lastQueryRef = useRef({});
  const detailCacheRef = useRef(new Map());

  const fetchOwnerWhatsapp = useCallback(async () => {
    try {
      const res = await api.get(`/settings?_t=${Date.now()}`);
      let raw = res.data?.data || res.data || {};
      let parsedWa = '';
      if (Array.isArray(raw)) {
        const waObj = raw.find((item) => item.key && item.key.toLowerCase().includes('whatsapp'));
        if (waObj) parsedWa = waObj.value || '';
      } else if (typeof raw === 'object') {
        parsedWa =
          raw.whatsapp_number || raw.whatsappComprobantes || raw.whatsapp || raw.telefono || '';
      }
      setOwnerWhatsapp(String(parsedWa || '').trim());
    } catch {
      // Silencioso: el campo sigue funcionando vacío para elegir contacto
    }
  }, []);

  const fetchSavedReports = useCallback(async (params = {}, { silent = false } = {}) => {
    lastQueryRef.current = params;
    if (!silent) setLoadingSaved(true);
    try {
      const cleanParams = {};
      if (params.startDate) cleanParams.startDate = params.startDate;
      if (params.endDate) cleanParams.endDate = params.endDate;

      const res = await api.get('/reports/saved', { params: cleanParams });
      setSavedReports(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error cargando reportes guardados:', err);
      if (!silent) {
        toast.error(err?.response?.data?.message || 'No se pudo cargar el historial de reportes');
      }
    } finally {
      if (!silent) setLoadingSaved(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedReports();
    fetchOwnerWhatsapp();
  }, [fetchSavedReports, fetchOwnerWhatsapp]);

  useEffect(() => {
    const handleUpdate = () => {
      fetchSavedReports(lastQueryRef.current, { silent: true });
    };
    socket.on('reports:saved_updated', handleUpdate);
    socket.on('config:update', fetchOwnerWhatsapp);
    socket.on('business_config_updated', fetchOwnerWhatsapp);
    return () => {
      socket.off('reports:saved_updated', handleUpdate);
      socket.off('config:update', fetchOwnerWhatsapp);
      socket.off('business_config_updated', fetchOwnerWhatsapp);
    };
  }, [fetchSavedReports, fetchOwnerWhatsapp]);

  const ensureFullReport = useCallback(async (reportOrId) => {
    const id = typeof reportOrId === 'string' ? reportOrId : reportOrId?.id;
    if (!id) return null;

    if (typeof reportOrId === 'object' && reportOrId?.snapshot?.kpis) {
      detailCacheRef.current.set(id, reportOrId);
      return reportOrId;
    }

    if (detailCacheRef.current.has(id)) {
      return detailCacheRef.current.get(id);
    }

    const res = await api.get(`/reports/saved/${id}`);
    const full = res.data;
    if (full?.id) {
      detailCacheRef.current.set(full.id, full);
    }
    return full;
  }, []);

  const openReportDetail = useCallback(
    async (reportSummary) => {
      if (!reportSummary?.id) return;
      setSelectedReport(reportSummary);
      if (reportSummary.snapshot?.kpis) return;

      setLoadingDetail(true);
      try {
        const full = await ensureFullReport(reportSummary.id);
        if (full) setSelectedReport(full);
      } catch (err) {
        console.error('Error cargando detalle del reporte:', err);
        toast.error(err?.response?.data?.message || 'No se pudo cargar el detalle del reporte');
      } finally {
        setLoadingDetail(false);
      }
    },
    [ensureFullReport]
  );

  const closeReportDetail = useCallback(() => {
    setSelectedReport(null);
  }, []);

  const saveCurrentReport = useCallback(
    async (payload) => {
      setSavingReport(true);
      try {
        const res = await api.post('/reports/saved', payload);
        const created = res.data?.report;
        if (created?.id) {
          detailCacheRef.current.set(created.id, created);
        }
        toast.success('Reporte archivado correctamente en el historial');
        await fetchSavedReports(lastQueryRef.current, { silent: true });
        return created || null;
      } catch (err) {
        console.error('Error guardando reporte:', err);
        toast.error(err?.response?.data?.message || 'No se pudo guardar el reporte');
        return null;
      } finally {
        setSavingReport(false);
      }
    },
    [fetchSavedReports]
  );

  const downloadSavedReportPdf = useCallback(
    async (reportSummary) => {
      if (!reportSummary?.id || exportingPdfId) return;
      setExportingPdfId(reportSummary.id);
      try {
        const full = await ensureFullReport(reportSummary);
        if (!full?.snapshot) throw new Error('Snapshot incompleto');

        await exportReportToPDF({
          title: full.title,
          periodLabel: full.periodLabel,
          emittedLabel: formatMexicoReportDateTime(full.createdAt),
          fileName: `Reporte_LyA_${sanitizeFileSlug(full.title)}.pdf`,
          notes: full.notes || '',
          productFilter: full.productFilter || 'ALL',
          snapshot: full.snapshot,
        });
        toast.success('Reporte PDF (Carta) descargado correctamente');
      } catch (err) {
        console.error('Error descargando PDF guardado:', err);
        toast.error('No se pudo generar el PDF del reporte guardado');
      } finally {
        setExportingPdfId(null);
      }
    },
    [ensureFullReport, exportingPdfId]
  );

  const downloadSavedReportExcel = useCallback(
    async (reportSummary) => {
      if (!reportSummary?.id || exportingExcelId) return;
      setExportingExcelId(reportSummary.id);
      try {
        const full = await ensureFullReport(reportSummary);
        if (!full?.snapshot) throw new Error('Snapshot incompleto');

        exportReportToExcel({
          title: full.title,
          periodLabel: full.periodLabel,
          emittedLabel: formatMexicoReportDateTime(full.createdAt),
          fileName: `Reporte_LyA_${sanitizeFileSlug(full.title)}.xlsx`,
          notes: full.notes || '',
          snapshot: full.snapshot,
        });
        toast.success('Reporte Excel exportado correctamente');
      } catch (err) {
        console.error('Error descargando Excel guardado:', err);
        toast.error('No se pudo generar el Excel del reporte guardado');
      } finally {
        setExportingExcelId(null);
      }
    },
    [ensureFullReport, exportingExcelId]
  );

  const sendSavedReportByEmail = useCallback(async (reportId, targetEmail = '') => {
    if (!reportId || sendingEmailId) return false;
    setSendingEmailId(reportId);
    try {
      const res = await api.post(`/reports/saved/${reportId}/email`, {
        targetEmail: String(targetEmail || '').trim() || undefined,
      });
      toast.success(res.data?.message || 'Reporte enviado por correo correctamente');
      return true;
    } catch (err) {
      console.error('Error enviando reporte por correo:', err);
      toast.error(err?.response?.data?.message || 'No se pudo enviar el reporte por correo');
      return false;
    } finally {
      setSendingEmailId(null);
    }
  }, [sendingEmailId]);

  const deleteSavedReport = useCallback(
    async (reportId) => {
      if (!reportId || deletingReportId) return false;
      setDeletingReportId(reportId);
      try {
        await api.delete(`/reports/saved/${reportId}`);
        detailCacheRef.current.delete(reportId);
        setSavedReports((prev) => prev.filter((r) => r.id !== reportId));
        setSelectedReport((prev) => (prev?.id === reportId ? null : prev));
        toast.success('Reporte eliminado del historial');
        return true;
      } catch (err) {
        console.error('Error eliminando reporte guardado:', err);
        toast.error(err?.response?.data?.message || 'No se pudo eliminar el reporte');
        return false;
      } finally {
        setDeletingReportId(null);
      }
    },
    [deletingReportId]
  );

  return {
    savedReports,
    loadingSaved,
    savingReport,
    selectedReport,
    loadingDetail,
    exportingPdfId,
    exportingExcelId,
    sendingEmailId,
    deletingReportId,
    ownerWhatsapp,
    fetchSavedReports,
    saveCurrentReport,
    openReportDetail,
    closeReportDetail,
    downloadSavedReportPdf,
    downloadSavedReportExcel,
    sendSavedReportByEmail,
    deleteSavedReport,
  };
};